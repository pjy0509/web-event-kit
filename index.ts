import {getGlobal, GlobalLike} from "./utils/get-global";
import packageJSON from "./package.json" with {type: 'json'};
import {resolveEventType} from './utils/resolve-event-type';
import {NormalizedListenerOptions, normalizeListenerOptions, SUPPORTED_LISTENER_OPTIONS, SupportedListenerOptions, toNativeListenerOptions} from './utils/supported-listener-options';
import {endTouchContact, EventPatchLike as EventPatch, isPointerEventType, isTouchEventType, synthesizeTouchEvent, touchEndTypes} from './utils/touch-synthesis';
import {KEY_CODE_MAP} from './utils/key-code-map';
import {isLegacyMediaQueryList, LegacyMediaQueryListLike, toMediaQueryListEvent} from './utils/legacy-media-query';

export {SupportedListenerOptions};

interface EventTargetLike extends EventTarget {
    attachEvent?(type: string, listener: (event: Event) => void): void;

    detachEvent?(type: string, listener: (event: Event) => void): void;
}

interface LegacyEvent extends Event {
    keyCode?: number;
    code?: string;
}

type IEWrapper = (event: Event) => void;

interface IEWrapperRecord {
    target: EventTarget;
    type: string;
    callback: EventListenerOrEventListenerObject;
    wrapper: IEWrapper;
}

interface ListenerRecord extends IEWrapperRecord {
    bucket: ListenerRecord[];
    resolvedType: string;
    capture: boolean;
    once: boolean;
    passive: boolean | undefined;
    signal: AbortSignal | undefined;
    onAbort: (() => void) | undefined;
    touch: boolean;
    // The kit's own pointer up/cancel watcher for the touch listeners of its target; never matched by `add` or `remove`.
    endWatcher: boolean;
    legacyMediaQuery: boolean;
    released: boolean;
}

export declare type ReleaseEventListener = () => void;

/**
 * Auxiliary helpers for {@link EventKitInstance} — environment probes and event factories.
 */
interface EventKitUtils {
    /**
     * Which `AddEventListenerOptions` members the current engine supports natively.
     *
     * @remarks
     * Detected once at load via the getter-probe technique. `once` and `signal`
     * are always emulated by the kit regardless of native support, so callers
     * only need this to reason about `passive` / `capture` forwarding.
     */
    get supportedOptions(): SupportedListenerOptions;

    /**
     * Resolves the event type the current environment actually dispatches.
     *
     * @remarks
     * Cordova `document` events and iOS `<video>` fullscreen events pass through
     * untouched; known alias chains and vendor prefixes are probed; unknown
     * (custom) types are returned unchanged — this never throws.
     */
    resolveType(target: EventTarget, type: string): string;

    /**
     * Creates an `Event`, falling back to `document.createEvent` + `initEvent`
     * on engines without the `Event` constructor (IE9–11).
     */
    createEvent(type: string, init?: EventInit): Event;

    /**
     * Creates a `CustomEvent`, falling back to `document.createEvent('CustomEvent')`
     * + `initCustomEvent` on engines without the `CustomEvent` constructor (IE9–11).
     */
    createCustomEvent<T>(type: string, init?: CustomEventInit<T>): CustomEvent<T>;
}

export interface EventKitInstance {
    /** The installed package version. */
    readonly version: string;

    readonly utils: EventKitUtils;

    /**
     * Attaches `callback` to `target` for `type` and returns a release function.
     *
     * @remarks
     * The same code behaves identically on every engine:
     * - The type is resolved through {@link EventKitUtils.resolveType}, but the
     *   callback always observes `event.type === type` as requested.
     * - `once` and `signal` are emulated in the kit, `passive: true` is emulated
     *   where unsupported (`preventDefault` becomes a no-op), `capture` degrades
     *   to the boolean form on legacy engines.
     * - `passive` is sent to the engine only when set. Unset, the engine's default
     *   applies: `touchstart` / `touchmove` listeners on `window`, `document` and
     *   `body` are passive from Chrome 55, Edge 79, Firefox 61, Safari 11.1 and
     *   iOS 11.3, `wheel` ones from Chrome 73, Edge 79, Firefox 84. Pass
     *   `passive: false` there to stop scrolling with `preventDefault()`.
     * - Every listener is attached through a wrapper, with `attachEvent` on
     *   targets without `addEventListener`. The wrapper fills what the event
     *   lacks (`currentTarget`, `target` from `srcElement`, `preventDefault`,
     *   `stopPropagation`, `KeyboardEvent.code` from `keyCode` except on
     *   `keypress`) and restores every change once the callback returns.
     * - A `MediaQueryList` that is not an `EventTarget` (before Chrome 39,
     *   Firefox 55, Safari 14, Edge 16; IE 10–11) is listened to through
     *   `addListener` for `change`, and the callback receives a
     *   `MediaQueryListEvent`-shaped object (`type`, `matches`, `media`,
     *   `target`) instead of the bare list legacy engines pass.
     * - On engines without touch events, `touch*` resolves to `pointer*` /
     *   `MSPointer*` and the callback receives synthesized `touches` /
     *   `targetTouches` / `changedTouches` lists, for mouse and pen pointers
     *   too; a mouse or pen moving with no button down does not call it.
     *   While a `touch*` listener is on the target, its pointer up and cancel
     *   end the contact, so it leaves `touches` with no `touchend` listener.
     * - Duplicate registrations (same target, type, callback, capture) are
     *   ignored per spec, and the release function returned does nothing:
     *   the first registration's release function or `remove` detaches it.
     *
     * The returned release function is idempotent and equivalent to calling
     * {@link EventKitInstance.remove} with the same arguments.
     */
    add(target: EventTarget, type: string, callback: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): ReleaseEventListener;

    /**
     * Detaches a listener previously attached with {@link EventKitInstance.add}.
     *
     * @remarks
     * Matching follows the native semantic: `target`, `type`, `callback`, and the
     * `capture` flag. If no kit-managed record matches, the call falls through to
     * the native `removeEventListener` so listeners attached outside the kit are
     * still removed.
     */
    remove(target: EventTarget, type: string, callback: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
}

const GLOBAL: GlobalLike = getGlobal();
const LISTENER_STORE: ListenerRecord[] = [];
const NOOP: () => void = function (): void {
}

const STORE_KEY: string = '__webEventKitListeners__';

function resolveBucket(target: EventTarget, create: boolean): ListenerRecord[] {
    const holder: Record<string, unknown> = target as unknown as Record<string, unknown>;

    try {
        const existing: unknown = holder[STORE_KEY];

        if (typeof existing !== 'undefined' && existing !== null) return existing as ListenerRecord[];
        if (!create) return LISTENER_STORE;

        const bucket: ListenerRecord[] = [];

        try {
            Object.defineProperty(target, STORE_KEY, {value: bucket, configurable: true, enumerable: false, writable: true});
        } catch (_: unknown) {
            holder[STORE_KEY] = bucket;
        }

        if (holder[STORE_KEY] !== bucket) return LISTENER_STORE;

        return bucket;
    } catch (_: unknown) {
        return LISTENER_STORE;
    }
}

function findListenerRecord(target: EventTarget, type: string, callback: EventListenerOrEventListenerObject, capture: boolean): ListenerRecord | undefined {
    const bucket: ListenerRecord[] = resolveBucket(target, false);

    for (let i: number = 0; i < bucket.length; i++) {
        const record: ListenerRecord = bucket[i];

        if (record.target === target && !record.endWatcher && record.type === type && record.callback === callback && record.capture === capture) return record;
    }

    return undefined;
}

function removeListenerRecord(record: ListenerRecord): void {
    const bucket: ListenerRecord[] = record.bucket;

    for (let i: number = 0; i < bucket.length; i++) {
        if (bucket[i] === record) {
            bucket.splice(i, 1);

            return;
        }
    }
}

// Closures, not Function#bind: IE 9–11 in IE 8 document mode do not have it.
function preventDefaultPolyfill(event: LegacyEvent): () => void {
    return function (): void {
        event.returnValue = false;
    };
}

function stopPropagationPolyfill(event: LegacyEvent): () => void {
    return function (): void {
        event.cancelBubble = true;
    };
}

function passivePreventDefault(): void {
    // Per spec, preventDefault() inside a passive listener does nothing.
}

function invokeCallback(callback: EventListenerOrEventListenerObject, target: EventTarget, event: Event): void {
    if (typeof callback === 'function') return callback.call(target, event);
    if (typeof callback === 'object' && callback !== null && typeof callback.handleEvent === 'function') return callback.handleEvent(event);
}

function patchEventProperty(event: Event, property: string, value: unknown, patches: EventPatch[]): void {
    const holder: Record<string, unknown> = event as unknown as Record<string, unknown>;
    let had: boolean = false;

    try {
        had = Object.prototype.hasOwnProperty.call(event, property);
    } catch (_: unknown) {
    }

    patches.push({property: property, had: had, previous: had ? holder[property] : undefined});

    defineEventProperty(event, property, value);
}

function restoreEventProperties(event: Event, patches: EventPatch[]): void {
    const holder: Record<string, unknown> = event as unknown as Record<string, unknown>;

    for (let i: number = patches.length - 1; i >= 0; i--) {
        const patch: EventPatch = patches[i];

        try {
            if (patch.had) defineEventProperty(event, patch.property, patch.previous);
            else delete holder[patch.property];
        } catch (_: unknown) {
        }
    }

    patches.length = 0;
}

function defineEventProperty(event: Event, property: string, value: unknown): void {
    try {
        Object.defineProperty(event, property, {value: value, configurable: true});
    } catch (_: unknown) {
        try {
            (event as unknown as Record<string, unknown>)[property] = value;
        } catch (__: unknown) {
        }
    }
}

function fixLegacyEvent(event: LegacyEvent, target: EventTarget, patches: EventPatch[]): void {
    if (typeof event.currentTarget === 'undefined' || event.currentTarget === null) patchEventProperty(event, 'currentTarget', target, patches);
    if ((typeof event.target === 'undefined' || event.target === null) && typeof event.srcElement !== 'undefined') patchEventProperty(event, 'target', event.srcElement, patches);
    if (typeof event.preventDefault !== 'function') patchEventProperty(event, 'preventDefault', preventDefaultPolyfill(event), patches);
    if (typeof event.stopPropagation !== 'function') patchEventProperty(event, 'stopPropagation', stopPropagationPolyfill(event), patches);
}

function fixKeyboardEvent(event: LegacyEvent, patches: EventPatch[]): void {
    // A keypress keyCode is the character's code point, not the key (UI Events 7.3.2).
    if (event.type === 'keypress') return;
    if (typeof event.keyCode === 'number' && typeof event.code === 'undefined') {
        const code: string | undefined = KEY_CODE_MAP[event.keyCode];

        if (typeof code === 'string') patchEventProperty(event, 'code', code, patches);
    }
}

function createDispatcher(record: ListenerRecord): IEWrapper {
    return function (event: Event | undefined): void {
        if (record.legacyMediaQuery) event = toMediaQueryListEvent(event, record.target as unknown as LegacyMediaQueryListLike);
        if (typeof event === 'undefined') event = GLOBAL.event; // IE: implicit global event object
        if (typeof event === 'undefined' || event === null) return;
        if (record.released) return;

        const current: Event = event;
        // Every change made for this listener is undone once it returns: the next listener gets the event as the engine sent it.
        const patches: EventPatch[] = [];

        try {
            fixLegacyEvent(current as LegacyEvent, record.target, patches);

            // A hovering mouse or pen has no touch counterpart: the listener is not called, and a `once` listener stays attached.
            if (record.touch && !synthesizeTouchEvent(current, record.resolvedType, patches)) return;
            if (record.once) releaseListenerRecord(record);
            if (record.passive === true && !SUPPORTED_LISTENER_OPTIONS.passive) patchEventProperty(current, 'preventDefault', passivePreventDefault, patches);
            if (record.resolvedType !== record.type) patchEventProperty(current, 'type', record.type, patches);

            fixKeyboardEvent(current as LegacyEvent, patches);
            invokeCallback(record.callback, record.target, current);
        } finally {
            restoreEventProperties(current, patches);
        }
    };
}

function attachNativeListener(record: ListenerRecord): boolean {
    const target: EventTarget = record.target;

    if (typeof target.addEventListener === 'function') {
        target.addEventListener(record.resolvedType, record.wrapper, toNativeListenerOptions(record));

        return true;
    }

    if (typeof (target as EventTargetLike).attachEvent === 'function') {
        (target as EventTargetLike).attachEvent!('on' + record.resolvedType, record.wrapper);

        return true;
    }

    // Before Chrome 39, Firefox 55, Safari 14 and Edge 16, and on IE 10–11, a MediaQueryList is not an EventTarget: only addListener.
    if (isLegacyMediaQueryList(target, record.resolvedType)) {
        record.legacyMediaQuery = true;
        target.addListener(record.wrapper);

        return true;
    }

    return false;
}

function detachNativeListener(record: ListenerRecord): void {
    const target: EventTarget = record.target;

    if (typeof target.removeEventListener === 'function') return target.removeEventListener(record.resolvedType, record.wrapper, toNativeListenerOptions(record));
    if (typeof (target as EventTargetLike).detachEvent === 'function') return (target as EventTargetLike).detachEvent!('on' + record.resolvedType, record.wrapper);
    if (isLegacyMediaQueryList(target, record.resolvedType)) return target.removeListener(record.wrapper);
}

function releaseListenerRecord(record: ListenerRecord): void {
    if (record.released) return;

    record.released = true;

    removeListenerRecord(record);

    try {
        detachNativeListener(record);
    } catch (_: unknown) {
    }

    if (typeof record.signal !== 'undefined' && typeof record.onAbort === 'function' && typeof record.signal.removeEventListener === 'function') {
        try {
            record.signal.removeEventListener('abort', record.onAbort, false);
        } catch (_: unknown) {
        }
    }

    record.onAbort = undefined;

    if (record.touch) unwatchTouchEnds(record);
}

function findEndWatcher(bucket: ListenerRecord[], target: EventTarget, type: string): boolean {
    for (let i: number = 0; i < bucket.length; i++) {
        if (bucket[i].endWatcher && bucket[i].target === target && bucket[i].resolvedType === type) return true;
    }

    return false;
}

// While a touch listener is on the target, its pointer up and cancel end the contact, whatever touch types were added.
function watchTouchEnds(record: ListenerRecord): void {
    const types: string[] = touchEndTypes(record.resolvedType);
    const bucket: ListenerRecord[] = record.bucket;

    for (let i: number = 0; i < types.length; i++) {
        if (findEndWatcher(bucket, record.target, types[i])) continue;

        const watcher: ListenerRecord = {
            bucket: bucket,
            target: record.target,
            type: types[i],
            callback: endTouchContact,
            wrapper: NOOP as IEWrapper,
            resolvedType: types[i],
            capture: false,
            once: false,
            passive: undefined,
            signal: undefined,
            onAbort: undefined,
            touch: false,
            endWatcher: true,
            legacyMediaQuery: false,
            released: false
        };

        watcher.wrapper = createDispatcher(watcher);

        if (attachNativeListener(watcher)) bucket.push(watcher);
    }
}

function unwatchTouchEnds(record: ListenerRecord): void {
    const bucket: ListenerRecord[] = record.bucket;

    for (let i: number = 0; i < bucket.length; i++) {
        if (bucket[i].touch && bucket[i].target === record.target) return;
    }

    for (let i: number = bucket.length - 1; i >= 0; i--) {
        if (bucket[i].endWatcher && bucket[i].target === record.target) releaseListenerRecord(bucket[i]);
    }
}

function createEventPolyfill(type: string, init?: EventInit): Event {
    try {
        return new Event(type, init);
    } catch (_: unknown) {
    }

    const event: Event = (GLOBAL.document as Document).createEvent('Event');

    event.initEvent(type, typeof init !== 'undefined' && init.bubbles === true, typeof init !== 'undefined' && init.cancelable === true);

    return event;
}

function createCustomEventPolyfill<T>(type: string, init?: CustomEventInit<T>): CustomEvent<T> {
    try {
        return new CustomEvent(type, init);
    } catch (_: unknown) {
    }

    const event: CustomEvent<T> = (GLOBAL.document as Document).createEvent('CustomEvent') as CustomEvent<T>;

    event.initCustomEvent(type, typeof init !== 'undefined' && init.bubbles === true, typeof init !== 'undefined' && init.cancelable === true, typeof init !== 'undefined' && typeof init.detail !== 'undefined' ? init.detail : (null as T));

    return event;
}

function copySupportedOptions(): SupportedListenerOptions {
    return {
        once: SUPPORTED_LISTENER_OPTIONS.once,
        passive: SUPPORTED_LISTENER_OPTIONS.passive,
        capture: SUPPORTED_LISTENER_OPTIONS.capture,
        some: SUPPORTED_LISTENER_OPTIONS.some,
        all: SUPPORTED_LISTENER_OPTIONS.all
    };
}

const EVENT_KIT_UTILS: EventKitUtils = {
    supportedOptions: copySupportedOptions(),
    resolveType: resolveEventType,
    createEvent: createEventPolyfill,
    createCustomEvent: createCustomEventPolyfill
};

// A getter in an object literal is ES5 syntax, a parse error in IE 8 document mode. Where accessors
// cannot be defined on a plain object (IE 8 mode), the copy made above stays.
try {
    Object.defineProperty(EVENT_KIT_UTILS, 'supportedOptions', {get: copySupportedOptions, enumerable: true, configurable: true});
} catch (_: unknown) {
}

const EventKit: EventKitInstance = {
    version: packageJSON.version,

    utils: EVENT_KIT_UTILS,

    add(target: EventTarget, type: string, callback: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): ReleaseEventListener {
        if (typeof target === 'undefined' || target === null) return NOOP;
        if (typeof type !== 'string' || type.length === 0) return NOOP;
        if (typeof callback !== 'function' && (typeof callback !== 'object' || callback === null)) return NOOP;

        const normalized: NormalizedListenerOptions = normalizeListenerOptions(options);
        const existing: ListenerRecord | undefined = findListenerRecord(target, type, callback, normalized.capture);

        if (typeof existing !== 'undefined') return NOOP;
        if (typeof normalized.signal !== 'undefined' && normalized.signal.aborted) return NOOP;

        const resolvedType: string = resolveEventType(target, type);
        const bucket: ListenerRecord[] = resolveBucket(target, true);
        const record: ListenerRecord = {
            bucket: bucket,
            target: target,
            type: type,
            callback: callback,
            wrapper: NOOP as IEWrapper,
            resolvedType: resolvedType,
            capture: normalized.capture,
            once: normalized.once,
            passive: normalized.passive,
            signal: normalized.signal,
            onAbort: undefined,
            touch: isTouchEventType(type) && isPointerEventType(resolvedType),
            endWatcher: false,
            legacyMediaQuery: false,
            released: false
        };

        record.wrapper = createDispatcher(record);

        if (!attachNativeListener(record)) return NOOP;

        bucket.push(record);

        if (record.touch) watchTouchEnds(record);
        if (typeof record.signal !== 'undefined' && typeof record.signal.addEventListener === 'function') {
            record.onAbort = function (): void {
                releaseListenerRecord(record);
            };

            record.signal.addEventListener('abort', record.onAbort, false);
        }

        return function (): void {
            releaseListenerRecord(record);
        };
    },

    remove(target: EventTarget, type: string, callback: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
        if (typeof target === 'undefined' || target === null) return;
        if (typeof type !== 'string' || type.length === 0) return;
        if (typeof callback !== 'function' && (typeof callback !== 'object' || callback === null)) return;

        const normalized: NormalizedListenerOptions = normalizeListenerOptions(options);
        const record: ListenerRecord | undefined = findListenerRecord(target, type, callback, normalized.capture);

        if (typeof record !== 'undefined') return releaseListenerRecord(record);

        const resolvedType: string = resolveEventType(target, type);

        if (typeof target.removeEventListener === 'function') return target.removeEventListener(resolvedType, callback, toNativeListenerOptions(normalized));
        if (typeof (target as EventTargetLike).detachEvent === 'function' && typeof callback === 'function') return (target as EventTargetLike).detachEvent!('on' + resolvedType, callback as IEWrapper);
        if (isLegacyMediaQueryList(target, resolvedType) && typeof callback === 'function') return target.removeListener(callback as IEWrapper);
    }
};

export default EventKit;

/**
 * The pre-EventTarget `MediaQueryList` listener API (before Chrome 39, Firefox 55, Safari 14 and Edge 16; IE 10–11).
 */
export interface LegacyMediaQueryListLike {
    matches?: boolean;
    media?: string;

    addListener(listener: (source: Event) => void): void;

    removeListener(listener: (source: Event) => void): void;
}

export const LEGACY_MEDIA_QUERY_EVENT_TYPE: string = 'change';

/**
 * Whether `target` can only be listened to through `addListener` / `removeListener`.
 *
 * @remarks
 * Only consulted once `addEventListener` and `attachEvent` are both absent, and only for
 * `change` — the one event a `MediaQueryList` dispatches.
 */
export function isLegacyMediaQueryList(target: unknown, type: string): target is LegacyMediaQueryListLike {
    if (type !== LEGACY_MEDIA_QUERY_EVENT_TYPE || typeof target !== 'object' || target === null) return false;

    const holder: Record<string, unknown> = target as Record<string, unknown>;

    return typeof holder.addListener === 'function' && typeof holder.removeListener === 'function';
}

function noop(): void {
}

/**
 * Builds a `MediaQueryListEvent`-shaped object for a legacy listener invocation.
 *
 * @remarks
 * Legacy engines call the listener with the `MediaQueryList` itself rather than an event.
 * Engines that already pass a real event (anything with a string `type`) are handed back
 * untouched.
 */
export function toMediaQueryListEvent(source: unknown, target: LegacyMediaQueryListLike): Event {
    if (typeof source === 'object' && source !== null && typeof (source as Record<string, unknown>).type === 'string') return source as Event;

    const list: LegacyMediaQueryListLike = typeof source === 'object' && source !== null ? source as LegacyMediaQueryListLike : target;

    return {
        type: LEGACY_MEDIA_QUERY_EVENT_TYPE,
        matches: list.matches === true,
        media: typeof list.media === 'string' ? list.media : '',
        target: target,
        currentTarget: target,
        srcElement: target,
        bubbles: false,
        cancelable: false,
        defaultPrevented: false,
        eventPhase: 2,
        isTrusted: true,
        timeStamp: new Date().getTime(),
        preventDefault: noop,
        stopPropagation: noop,
        stopImmediatePropagation: noop
    } as unknown as Event;
}

import {getGlobal, GlobalLike} from "./get-global";
import {contains} from "./contains";

const GLOBAL: GlobalLike = getGlobal();

export interface SyntheticTouch {
    identifier: number;
    target: EventTarget | null;
    screenX: number;
    screenY: number;
    clientX: number;
    clientY: number;
    pageX: number;
    pageY: number;
    radiusX: number;
    radiusY: number;
    rotationAngle: number;
    force: number;
}

export interface SyntheticTouchList extends Array<SyntheticTouch> {
    item(index: number): SyntheticTouch | null;
}

interface PointerLikeEvent extends Event {
    pointerId?: number;
    screenX?: number;
    screenY?: number;
    clientX?: number;
    clientY?: number;
    pageX?: number;
    pageY?: number;
    width?: number;
    height?: number;
    rotation?: number;
    pressure?: number;
    buttons?: number;
    pointerType?: string | number;
}

type TouchPhase = 'start' | 'move' | 'end' | 'cancel';

const TOUCH_TYPES: string[] = ['touchstart', 'touchmove', 'touchend', 'touchcancel'];
const POINTER_PHASE_MAP: Record<string, TouchPhase> = {
    'pointerdown': 'start',
    'MSPointerDown': 'start',
    'pointermove': 'move',
    'MSPointerMove': 'move',
    'pointerup': 'end',
    'MSPointerUp': 'end',
    'pointercancel': 'cancel',
    'MSPointerCancel': 'cancel'
};

// IE 10 names the pointer type by number: 3 pen, 4 mouse (MSPOINTER_TYPE_PEN, MSPOINTER_TYPE_MOUSE).
const HOVERING_POINTER_TYPES: (string | number)[] = ['mouse', 'pen', 3, 4];

interface Contact {
    touch: SyntheticTouch;
    // The pointerup or pointercancel that ended it, as seen by the end watcher; dropped once another event comes.
    endedBy: Event | undefined;
}

const CONTACTS: Contact[] = [];

export function isTouchEventType(type: string): boolean {
    return contains(TOUCH_TYPES, type);
}

export function isPointerEventType(type: string): boolean {
    return typeof POINTER_PHASE_MAP[type] !== 'undefined';
}

function createTouchList(touches: SyntheticTouch[]): SyntheticTouchList {
    const list: SyntheticTouchList = touches.slice() as SyntheticTouchList;

    list.item = function (index: number): SyntheticTouch | null {
        if (index >= 0 && index < list.length) return list[index];

        return null;
    };

    return list;
}

function pointerIdOf(event: Event): number {
    const pointerId: unknown = (event as PointerLikeEvent).pointerId;

    return typeof pointerId === 'number' ? pointerId : 0;
}

function findContact(identifier: number): number {
    for (let i: number = 0; i < CONTACTS.length; i++) {
        if (CONTACTS[i].touch.identifier === identifier) return i;
    }

    return -1;
}

function dropEndedContacts(event: Event): void {
    for (let i: number = CONTACTS.length - 1; i >= 0; i--) {
        const endedBy: Event | undefined = CONTACTS[i].endedBy;

        if (typeof endedBy !== 'undefined' && endedBy !== event) CONTACTS.splice(i, 1);
    }
}

function activeTouches(): SyntheticTouch[] {
    const touches: SyntheticTouch[] = [];

    for (let i: number = 0; i < CONTACTS.length; i++) touches.push(CONTACTS[i].touch);

    return touches;
}

/**
 * The pointer types that end a contact for a touch listener attached to `resolvedType`.
 */
export function touchEndTypes(resolvedType: string): string[] {
    return resolvedType.charAt(0) === 'M' ? ['MSPointerUp', 'MSPointerCancel'] : ['pointerup', 'pointercancel'];
}

/**
 * Marks the contact of a pointerup or pointercancel as ended.
 *
 * @remarks
 * A `touchend` listener of the same event still finds it; any later event drops it, so a contact
 * ends even where no `touchend` listener is added.
 */
export function endTouchContact(event: Event): void {
    const index: number = findContact(pointerIdOf(event));

    if (index > -1) CONTACTS[index].endedBy = event;
}

function scrollOffsetX(): number {
    if (typeof GLOBAL.pageXOffset === 'number') return GLOBAL.pageXOffset;
    if (typeof GLOBAL.document !== 'undefined' && typeof GLOBAL.document.documentElement !== 'undefined') return GLOBAL.document.documentElement.scrollLeft;

    return 0;
}

function scrollOffsetY(): number {
    if (typeof GLOBAL.pageYOffset === 'number') return GLOBAL.pageYOffset;
    if (typeof GLOBAL.document !== 'undefined' && typeof GLOBAL.document.documentElement !== 'undefined') return GLOBAL.document.documentElement.scrollTop;

    return 0;
}

function createSyntheticTouch(event: PointerLikeEvent, target: EventTarget | null): SyntheticTouch {
    const clientX: number = typeof event.clientX === 'number' ? event.clientX : 0;
    const clientY: number = typeof event.clientY === 'number' ? event.clientY : 0;

    return {
        identifier: typeof event.pointerId === 'number' ? event.pointerId : 0,
        target: target,
        screenX: typeof event.screenX === 'number' ? event.screenX : 0,
        screenY: typeof event.screenY === 'number' ? event.screenY : 0,
        clientX: clientX,
        clientY: clientY,
        pageX: typeof event.pageX === 'number' ? event.pageX : clientX + scrollOffsetX(),
        pageY: typeof event.pageY === 'number' ? event.pageY : clientY + scrollOffsetY(),
        radiusX: typeof event.width === 'number' ? event.width / 2 : 0,
        radiusY: typeof event.height === 'number' ? event.height / 2 : 0,
        rotationAngle: typeof event.rotation === 'number' ? event.rotation : 0,
        force: typeof event.pressure === 'number' ? event.pressure : 0
    };
}

export interface EventPatchLike {
    property: string;
    had: boolean;
    previous: unknown;
}

function defineTouchList(event: Event, property: string, list: SyntheticTouchList, patches: EventPatchLike[]): void {
    const holder: Record<string, unknown> = event as unknown as Record<string, unknown>;
    let had: boolean = false;

    try {
        had = Object.prototype.hasOwnProperty.call(event, property);
    } catch (_: unknown) {
    }

    patches.push({property: property, had: had, previous: had ? holder[property] : undefined});

    try {
        Object.defineProperty(event, property, {value: list, configurable: true});
    } catch (_: unknown) {
        holder[property] = list;
    }
}

function filterByTarget(touches: SyntheticTouch[], target: EventTarget | null): SyntheticTouch[] {
    const filtered: SyntheticTouch[] = [];

    for (let i: number = 0; i < touches.length; i++) {
        if (touches[i].target === target) filtered.push(touches[i]);
    }

    return filtered;
}

// A mouse with no button down or a pen off the surface moves without contact; a touch has no such move.
function isHovering(event: PointerLikeEvent, phase: TouchPhase): boolean {
    return phase === 'move' && event.buttons === 0 && contains(HOVERING_POINTER_TYPES, event.pointerType as string | number);
}

/**
 * Sets the touch lists on a pointer event for a `touch*` listener.
 *
 * @returns `false` for a hovering mouse or pen, which no touch listener is called for.
 */
export function synthesizeTouchEvent(event: Event, resolvedType: string, patches: EventPatchLike[]): boolean {
    const phase: TouchPhase | undefined = POINTER_PHASE_MAP[resolvedType];

    if (typeof phase === 'undefined') return true;

    const pointerEvent: PointerLikeEvent = event as PointerLikeEvent;

    dropEndedContacts(event);

    const index: number = findContact(pointerIdOf(event));

    if (isHovering(pointerEvent, phase)) {
        // Its release reached no end watcher (released off the target): the contact is over.
        if (index > -1) CONTACTS.splice(index, 1);

        return false;
    }

    const originTarget: EventTarget | null = index > -1 ? CONTACTS[index].touch.target : event.target;
    const touch: SyntheticTouch = createSyntheticTouch(pointerEvent, originTarget);

    if (phase === 'start' || phase === 'move') {
        if (index > -1) CONTACTS[index] = {touch: touch, endedBy: undefined};
        else CONTACTS.push({touch: touch, endedBy: undefined});
    } else {
        if (index > -1) CONTACTS.splice(index, 1);
    }

    const touches: SyntheticTouch[] = activeTouches();

    defineTouchList(event, 'touches', createTouchList(touches), patches);
    defineTouchList(event, 'targetTouches', createTouchList(filterByTarget(touches, originTarget)), patches);
    defineTouchList(event, 'changedTouches', createTouchList([touch]), patches);

    return true;
}

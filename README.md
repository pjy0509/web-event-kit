![npm](https://img.shields.io/npm/v/web-event-kit)
![bundle size](https://img.shields.io/bundlephobia/minzip/web-event-kit)
![types](https://img.shields.io/npm/types/web-event-kit)

*English · [한국어](./README.ko.md)*

# web-event-kit

A TypeScript library that adds and removes event listeners the same way in every browser from IE 9 up.

- Adds a listener with `add` and returns a release function.
- Attaches the event name the engine dispatches: vendor prefixes and older names (`mousewheel`, `MSPointerDown`, `webkitTransitionEnd`).
- Handles the `once`, `passive` and `signal` options itself on engines without them.
- Gives `touch*` listeners touch lists built from pointer events where the engine has no touch events.
- Listens to a `MediaQueryList` that has only `addListener`.
- Attaches Cordova's `document` events and iOS `<video>` fullscreen events under their own names.

```bash
npm install web-event-kit
```

## API at a glance

| Member | Type | Description |
| --- | --- | --- |
| `EventKit.version` | `string` | Installed package version |
| `EventKit.add(target, type, callback, options?)` | `ReleaseEventListener` | Add a listener and return its release function |
| `EventKit.remove(target, type, callback, options?)` | `void` | Remove the listener with the same target, type, callback and `capture` |
| `EventKit.utils.resolveType(target, type)` | `string` | The event name the engine dispatches for `type` |
| `EventKit.utils.supportedOptions` | `SupportedListenerOptions` | `{once, passive, capture, some, all}`: listener options the engine supports |
| `EventKit.utils.createEvent(type, init?)` | `Event` | New `Event` (IE 9–11: `document.createEvent`) |
| `EventKit.utils.createCustomEvent(type, init?)` | `CustomEvent<T>` | New `CustomEvent` (IE 9–11: `initCustomEvent`) |

`options` is what `addEventListener` takes: a `boolean` (capture) or `{capture, once, passive, signal}`.

`ReleaseEventListener` is `() => void`. A second call does nothing.

---

## ESM

```js
import EventKit from 'web-event-kit'

const release = EventKit.add(window, 'resize', onResize, {passive: true})
release()                                                   // removes onResize

const controller = new AbortController()
EventKit.add(document, 'visibilitychange', onVisibility, {signal: controller.signal})
EventKit.add(button, 'click', onFirstClick, {once: true})   // removed after the first click
controller.abort()                                          // removes onVisibility

EventKit.add(element, 'wheel', onWheel, true)
EventKit.remove(element, 'wheel', onWheel, true)            // same arguments as add
```

## CommonJS

```js
const { default: EventKit } = require('web-event-kit')

const release = EventKit.add(document, 'deviceready', function () {
  // Cordova event, attached under this name
})
```

## UMD (browser `<script>`)

```html
<script src="https://unpkg.com/web-event-kit/dist/event-kit.umd.min.js"></script>
<script>
    var kit = window.EventKit.default

    // IE 10–11: attached to MSPointerDown or pointerdown, event.type is 'touchstart'
    var release = kit.add(document.body, 'touchstart', function (event) {
        console.log(event.type, event.touches.length, event.changedTouches[0].clientX)
    })
</script>
```

## TypeScript

```ts
import EventKit, {type EventKitInstance, type ReleaseEventListener, type SupportedListenerOptions} from 'web-event-kit'

const kit: EventKitInstance = EventKit
const release: ReleaseEventListener = kit.add(video, 'webkitbeginfullscreen', onEnterFullscreen)
const options: SupportedListenerOptions = kit.utils.supportedOptions
```

## Listeners

- Adding the same target, type, callback and `capture` twice adds one listener, as `addEventListener` does. The second `add` returns a release function that does nothing.
- `add` adds nothing in these cases. The release function it returns does nothing.
  - `target` is `null` or `undefined`
  - `type` is empty
  - `callback` is neither a function nor an object
  - `signal` is already aborted
  - the target has none of `addEventListener`, `attachEvent` and (for `'change'`) `addListener`
- The kit runs `once` and `signal` itself on every engine, also where the engine supports them.
  - A `once` listener is removed before its callback runs.
  - `signal` takes an `AbortSignal` or any object with `aborted` and `addEventListener`.
- `passive` is passed to the engine only when set. Unset, the browser's default applies: `touchstart`, `touchmove` and `wheel` listeners on `window`, `document` and `body` are passive, so pass `passive: false` there when `preventDefault()` must stop scrolling (touch from Chrome 55, Firefox 61, Safari 11.1; wheel from Chrome 73, Firefox 84).
- On engines without the `passive` option, `preventDefault()` does nothing in a listener added with `passive: true`.
- `attachEvent` has no capture phase. There a capture listener runs during bubbling.
- The engine holds a wrapper, not `callback`. `removeEventListener(type, callback)` does not remove a listener added with `add`: remove it with `remove` or the release function.
- When no listener added with `add` matches, `remove` calls the engine's method (`removeEventListener`, `detachEvent` or `removeListener`) with the resolved name. This also removes listeners added without the kit.

## Event names

`add`, `remove` and `utils.resolveType` pick the name to attach in this order:

1. On `document`, Cordova's events, unchanged: `deviceready`, `pause`, `resume`, `backbutton`, `menubutton`, `searchbutton`, `startcallbutton`, `endcallbutton`, `volumedownbutton`, `volumeupbutton`, `activated`, `cordovacallbackerror`.
2. On an element with `webkitEnterFullscreen` (iOS `<video>`), `webkitbeginfullscreen`, `webkitendfullscreen` and `webkitpresentationmodechanged`, unchanged.
3. The first of `type` and the names in the table below that the engine supports.
4. Where none is supported, each name's `webkit`, `moz`, `ms`, `MS`, `o` or `O` prefixed form.
5. Where none is found, `type` unchanged (custom events included).

| `type` | Names tried after it, in order |
| --- | --- |
| `wheel` | `mousewheel`, `DOMMouseScroll` |
| `fullscreenchange`, `fullscreenerror` | `webkit`, `moz`, `MS`, `ms` forms (`webkitfullscreenchange`, `MSFullscreenChange`) |
| `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `pointerover`, `pointerout`, `gotpointercapture`, `lostpointercapture` | `MS` form (`MSPointerDown`, `MSGotPointerCapture`) |
| `pointerenter`, `pointerleave` | `MSPointerEnter`, `MSPointerLeave`, then `mouseenter`, `mouseleave` |
| `pointerlockchange`, `pointerlockerror` | `webkit`, `moz`, `ms` forms |
| `touchstart`, `touchmove`, `touchend`, `touchcancel` | `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, then their `MS` forms |
| `transitionrun`, `transitionstart` | `webkitTransitionRun`, `webkitTransitionStart` |
| `transitionend` | `webkitTransitionEnd`, `oTransitionEnd`, `otransitionend`, `MSTransitionEnd` |
| `animationstart`, `animationiteration`, `animationend` | `webkit`, `o`, `MS` forms (`webkitAnimationEnd`, `oanimationend`, `MSAnimationEnd`) |
| `visibilitychange` | `webkit`, `moz`, `ms` forms |

The callback gets `event.type` as the `type` passed to `add`.

## The event the callback gets

Before the callback runs, the kit sets what the event lacks. Once the callback returns, it undoes every change: other listeners get the event as the engine sent it.

| Property | Set when | Value |
| --- | --- | --- |
| `type` | another name was attached | the `type` passed to `add` |
| `currentTarget` | the event has none (`attachEvent`) | the target passed to `add` |
| `target` | the event has none | `srcElement` |
| `preventDefault()` | the event has none | sets `returnValue = false` |
| `stopPropagation()` | the event has none | sets `cancelBubble = true` |
| `preventDefault()` | passive listener, engine without the `passive` option | does nothing |
| `code` | the event has `keyCode` and no `code`, except `keypress` | the key's `KeyboardEvent.code` |
| `touches`, `targetTouches`, `changedTouches` | `touch*` listener attached to pointer events | see below |

`code` covers 101 keys: letters, digits, F1–F12, modifier, arrow, editing and paging keys, the numpad and punctuation. Shift, Control and Alt read as `ShiftLeft`, `ControlLeft` and `AltLeft`. Other keys get no `code`.

## Touch from pointer events

Where the target, `document` and the global object have no `ontouchstart`, `touch*` listeners are attached to pointer events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`, or the `MSPointer` forms on IE 10).

- The callback gets the pointer event. Its `type` is the touch event's name, and `touches`, `targetTouches` and `changedTouches` are added.
- `pointerType` tells a finger, a pen and a mouse apart.
- Mouse and pen input also comes as touch events. Pressing is `touchstart`, dragging `touchmove`, releasing `touchend`.
- No `touchmove` listener is called for a mouse or a pen moving with no button down.
- `touches` holds the contacts in progress, `targetTouches` those that started on the same target, `changedTouches` the contact of this event. Each list is an array with `item(index)`.

| Touch field | From the pointer event |
| --- | --- |
| `identifier` | `pointerId` |
| `target` | the target of the contact's first event |
| `screenX`, `screenY`, `clientX`, `clientY`, `pageX`, `pageY` | same fields (`pageX`, `pageY`: `clientX`, `clientY` plus the scroll position where the event has none) |
| `radiusX`, `radiusY` | half of `width`, `height` |
| `rotationAngle` | `rotation` |
| `force` | `pressure` |

## Legacy `MediaQueryList`

Where a `MediaQueryList` has no `addEventListener`, `add(list, 'change', callback)` uses `addListener`. `remove` and the release function use `removeListener`.

The callback gets an object shaped like `MediaQueryListEvent` in place of the list: `type` (`'change'`), `matches`, `media`, `target`, `currentTarget`.

```js
const list = window.matchMedia('(prefers-color-scheme: dark)')

const release = EventKit.add(list, 'change', function (event) {
  console.log(event.matches)
})
```

## Notes

- On IE 9–11, `createEvent` reads `bubbles` and `cancelable` from `init`, and `createCustomEvent` also `detail`.

## Browser support

Runs down to **IE 9**.

| The engine lacks | Engines | The kit |
| --- | --- | --- |
| `passive` option | IE · before Chrome 51, Firefox 49, Safari 10, Edge 16 | makes `preventDefault()` do nothing in a passive listener |
| `KeyboardEvent.code` | IE · before Chrome 48, Firefox 38, Safari 10.1, Edge 79 | sets `code` from `keyCode` |
| `MediaQueryList` as an `EventTarget` | IE 10–11 · before Chrome 39, Firefox 55, Safari 14, Edge 16 | uses `addListener` |
| `Event` and `CustomEvent` constructors | IE 9–11 | uses `document.createEvent` |
| touch events | IE 10–11 · Safari 13+ on macOS · Chrome on a device without a touch screen | attaches `touch*` listeners to pointer events |
| touch and pointer events | IE 9 · Safari before 13 on macOS | calls no `touch*` listener |

Versions are from MDN browser-compat-data.

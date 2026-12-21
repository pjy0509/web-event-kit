![npm](https://img.shields.io/npm/v/web-event-kit)
![bundle size](https://img.shields.io/bundlephobia/minzip/web-event-kit)
![types](https://img.shields.io/npm/types/web-event-kit)

*[English](./README.md) · 한국어*

# web-event-kit

IE 9 이상의 모든 브라우저에서 같은 방식으로 이벤트 리스너를 등록하고 해제하는 TypeScript 라이브러리입니다.

- `add`로 리스너를 등록하고 해제 함수를 반환합니다.
- 엔진이 발생시키는 이벤트 이름으로 등록합니다. 벤더 프리픽스와 이전 이름(`mousewheel`, `MSPointerDown`, `webkitTransitionEnd`)을 포함합니다.
- `once`, `passive`, `signal` 옵션을 지원하지 않는 엔진에서는 라이브러리가 직접 처리합니다.
- 터치 이벤트가 없는 엔진에서는 포인터 이벤트로 `touch*` 리스너의 터치 목록을 생성합니다.
- `addListener`만 있는 `MediaQueryList`에도 리스너를 등록합니다.
- Cordova의 `document` 이벤트와 iOS `<video>` 전체 화면 이벤트는 이름을 바꾸지 않고 등록합니다.

```bash
npm install web-event-kit
```

## API 한눈에 보기

| 멤버 | 타입 | 설명 |
| --- | --- | --- |
| `EventKit.version` | `string` | 설치된 패키지 버전 |
| `EventKit.add(target, type, callback, options?)` | `ReleaseEventListener` | 리스너 등록 후 해제 함수 반환 |
| `EventKit.remove(target, type, callback, options?)` | `void` | target, type, callback, `capture`가 같은 리스너 해제 |
| `EventKit.utils.resolveType(target, type)` | `string` | `type`에 대해 엔진이 발생시키는 이벤트 이름 |
| `EventKit.utils.supportedOptions` | `SupportedListenerOptions` | `{once, passive, capture, some, all}`: 엔진이 지원하는 리스너 옵션 |
| `EventKit.utils.createEvent(type, init?)` | `Event` | `Event` 생성(IE 9–11: `document.createEvent`) |
| `EventKit.utils.createCustomEvent(type, init?)` | `CustomEvent<T>` | `CustomEvent` 생성(IE 9–11: `initCustomEvent`) |

`options`에는 `addEventListener`와 같이 `boolean`(capture) 또는 `{capture, once, passive, signal}`을 지정합니다.

`ReleaseEventListener`는 `() => void`입니다. 두 번째 호출부터는 아무 동작도 하지 않습니다.

---

## ESM

```js
import EventKit from 'web-event-kit'

const release = EventKit.add(window, 'resize', onResize, {passive: true})
release()                                                   // onResize 해제

const controller = new AbortController()
EventKit.add(document, 'visibilitychange', onVisibility, {signal: controller.signal})
EventKit.add(button, 'click', onFirstClick, {once: true})   // 첫 클릭 후 해제
controller.abort()                                          // onVisibility 해제

EventKit.add(element, 'wheel', onWheel, true)
EventKit.remove(element, 'wheel', onWheel, true)            // add와 같은 인자
```

## CommonJS

```js
const { default: EventKit } = require('web-event-kit')

const release = EventKit.add(document, 'deviceready', function () {
  // Cordova 이벤트(이름 변경 없음)
})
```

## UMD (브라우저 `<script>`)

```html
<script src="https://unpkg.com/web-event-kit/dist/event-kit.umd.min.js"></script>
<script>
    var kit = window.EventKit.default

    // IE 10–11: MSPointerDown 또는 pointerdown에 등록, event.type은 'touchstart'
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

## 리스너

- 같은 target, type, callback, `capture`로 두 번 등록해도 `addEventListener`와 같이 리스너는 하나입니다. 두 번째 `add`는 아무 동작도 하지 않는 해제 함수를 반환합니다.
- 다음 경우 `add`는 리스너를 등록하지 않습니다. 반환하는 해제 함수는 아무 동작도 하지 않습니다.
  - `target`이 `null` 또는 `undefined`
  - `type`이 빈 문자열
  - `callback`이 함수도 객체도 아님
  - `signal`이 이미 중단됨
  - target에 `addEventListener`, `attachEvent`, (`'change'`의 경우) `addListener`가 모두 없음
- `once`와 `signal`은 엔진의 지원 여부와 관계없이 모든 엔진에서 라이브러리가 직접 처리합니다.
  - `once` 리스너는 콜백 실행 전에 해제됩니다.
  - `signal`에는 `AbortSignal` 또는 `aborted`와 `addEventListener`가 있는 객체를 지정합니다.
- `passive`는 지정한 경우에만 엔진에 전달합니다. 지정하지 않으면 브라우저 기본값이 적용되어 `window`, `document`, `body`의 `touchstart`, `touchmove`, `wheel` 리스너는 passive로 등록됩니다. 이 리스너에서 `preventDefault()`로 스크롤을 막으려면 `passive: false`를 지정합니다(터치: Chrome 55, Firefox 61, Safari 11.1부터, 휠: Chrome 73, Firefox 84부터).
- `passive` 옵션을 지원하지 않는 엔진에서는 `passive: true`로 등록한 리스너의 `preventDefault()`가 아무 동작도 하지 않습니다.
- `attachEvent`에는 캡처 단계가 없습니다. `attachEvent`로 등록한 캡처 리스너는 버블링 단계에서 실행됩니다.
- 엔진에는 `callback` 대신 래퍼가 등록됩니다. `add`로 등록한 리스너는 `removeEventListener(type, callback)`로 해제되지 않습니다. `remove` 또는 해제 함수로 해제합니다.
- `remove`는 `add`로 등록한 리스너 중 일치하는 리스너가 없으면 엔진의 메서드(`removeEventListener`, `detachEvent`, `removeListener`)를 해석된 이름으로 호출합니다. 라이브러리 없이 등록한 리스너도 해제됩니다.

## 이벤트 이름

`add`, `remove`, `utils.resolveType`은 다음 순서로 등록할 이름을 정합니다.

1. `document`의 Cordova 이벤트는 이름을 바꾸지 않습니다: `deviceready`, `pause`, `resume`, `backbutton`, `menubutton`, `searchbutton`, `startcallbutton`, `endcallbutton`, `volumedownbutton`, `volumeupbutton`, `activated`, `cordovacallbackerror`.
2. `webkitEnterFullscreen`이 있는 요소(iOS `<video>`)의 `webkitbeginfullscreen`, `webkitendfullscreen`, `webkitpresentationmodechanged`는 이름을 바꾸지 않습니다.
3. `type`과 아래 표의 이름 중 엔진이 지원하는 첫 번째 이름을 사용합니다.
4. 지원하는 이름이 없으면 각 이름의 `webkit`, `moz`, `ms`, `MS`, `o`, `O` 프리픽스 형태를 찾습니다.
5. 찾지 못하면 `type`을 변경 없이 사용합니다(사용자 정의 이벤트 포함).

| `type` | 이후 시도하는 이름(순서대로) |
| --- | --- |
| `wheel` | `mousewheel`, `DOMMouseScroll` |
| `fullscreenchange`, `fullscreenerror` | `webkit`, `moz`, `MS`, `ms` 형태(`webkitfullscreenchange`, `MSFullscreenChange`) |
| `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `pointerover`, `pointerout`, `gotpointercapture`, `lostpointercapture` | `MS` 형태(`MSPointerDown`, `MSGotPointerCapture`) |
| `pointerenter`, `pointerleave` | `MSPointerEnter`, `MSPointerLeave`, 이후 `mouseenter`, `mouseleave` |
| `pointerlockchange`, `pointerlockerror` | `webkit`, `moz`, `ms` 형태 |
| `touchstart`, `touchmove`, `touchend`, `touchcancel` | `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, 이후 각 `MS` 형태 |
| `transitionrun`, `transitionstart` | `webkitTransitionRun`, `webkitTransitionStart` |
| `transitionend` | `webkitTransitionEnd`, `oTransitionEnd`, `otransitionend`, `MSTransitionEnd` |
| `animationstart`, `animationiteration`, `animationend` | `webkit`, `o`, `MS` 형태(`webkitAnimationEnd`, `oanimationend`, `MSAnimationEnd`) |
| `visibilitychange` | `webkit`, `moz`, `ms` 형태 |

콜백이 받는 `event.type`은 `add`에 지정한 `type`입니다.

## 콜백이 받는 이벤트

콜백 실행 전에 이벤트에 없는 속성을 설정합니다. 콜백이 끝나면 모든 변경을 되돌립니다. 다른 리스너는 엔진이 발생시킨 원래 이벤트를 받습니다.

| 속성 | 설정 조건 | 값 |
| --- | --- | --- |
| `type` | 다른 이름으로 등록한 경우 | `add`에 지정한 `type` |
| `currentTarget` | 이벤트에 없음(`attachEvent`) | `add`에 지정한 target |
| `target` | 이벤트에 없음 | `srcElement` |
| `preventDefault()` | 이벤트에 없음 | `returnValue = false` 설정 |
| `stopPropagation()` | 이벤트에 없음 | `cancelBubble = true` 설정 |
| `preventDefault()` | `passive` 옵션을 지원하지 않는 엔진의 passive 리스너 | 동작 없음 |
| `code` | `keyCode`가 있고 `code`가 없는 이벤트(`keypress` 제외) | 해당 키의 `KeyboardEvent.code` |
| `touches`, `targetTouches`, `changedTouches` | 포인터 이벤트에 등록한 `touch*` 리스너 | 아래 참고 |

`code`는 문자, 숫자, F1–F12, 보조·방향·편집·페이지 이동 키, 숫자 키패드, 문장 부호의 101개 키를 지원합니다. Shift, Control, Alt는 `ShiftLeft`, `ControlLeft`, `AltLeft`입니다. 목록에 없는 키에는 `code`를 설정하지 않습니다.

## 포인터 이벤트 기반 터치

target, `document`, 전역 객체에 `ontouchstart`가 없으면 `touch*` 리스너를 포인터 이벤트(`pointerdown`, `pointermove`, `pointerup`, `pointercancel`, IE 10은 `MSPointer` 형태)에 등록합니다.

- 콜백은 포인터 이벤트를 받습니다. `type`은 터치 이벤트 이름이고, `touches`, `targetTouches`, `changedTouches`가 추가됩니다.
- 손가락, 펜, 마우스는 `pointerType`으로 구분합니다.
- 마우스와 펜 입력도 터치 이벤트로 전달합니다. 누르기는 `touchstart`, 끌기는 `touchmove`, 놓기는 `touchend`입니다.
- 버튼을 누르지 않은 마우스나 펜의 이동에는 `touchmove` 리스너를 호출하지 않습니다.
- `touches`는 진행 중인 접촉, `targetTouches`는 같은 target에서 시작한 접촉, `changedTouches`는 이번 이벤트의 접촉입니다. 각 목록은 `item(index)`가 있는 배열입니다.

| 터치 필드 | 포인터 이벤트의 값 |
| --- | --- |
| `identifier` | `pointerId` |
| `target` | 접촉의 첫 이벤트의 target |
| `screenX`, `screenY`, `clientX`, `clientY`, `pageX`, `pageY` | 같은 필드(`pageX`, `pageY`가 없으면 `clientX`, `clientY`에 스크롤 위치를 더한 값) |
| `radiusX`, `radiusY` | `width`, `height`의 절반 |
| `rotationAngle` | `rotation` |
| `force` | `pressure` |

## 레거시 `MediaQueryList`

`MediaQueryList`에 `addEventListener`가 없으면 `add(list, 'change', callback)`은 `addListener`로 등록합니다. `remove`와 해제 함수는 `removeListener`로 해제합니다.

콜백은 `MediaQueryList` 객체 대신 `MediaQueryListEvent` 형태의 객체를 받습니다: `type`(`'change'`), `matches`, `media`, `target`, `currentTarget`.

```js
const list = window.matchMedia('(prefers-color-scheme: dark)')

const release = EventKit.add(list, 'change', function (event) {
  console.log(event.matches)
})
```

## 참고

- IE 9–11에서 `createEvent`는 `init`의 `bubbles`, `cancelable`을 사용하고, `createCustomEvent`는 `detail`도 사용합니다.

## 브라우저 지원

**IE 9**까지 동작합니다.

| 엔진에 없는 기능 | 엔진 | 동작 |
| --- | --- | --- |
| `passive` 옵션 | IE · Chrome 51, Firefox 49, Safari 10, Edge 16 미만 | passive 리스너의 `preventDefault()` 동작 없음 |
| `KeyboardEvent.code` | IE · Chrome 48, Firefox 38, Safari 10.1, Edge 79 미만 | `keyCode`로 `code` 설정 |
| `EventTarget`인 `MediaQueryList` | IE 10–11 · Chrome 39, Firefox 55, Safari 14, Edge 16 미만 | `addListener` 사용 |
| `Event`, `CustomEvent` 생성자 | IE 9–11 | `document.createEvent` 사용 |
| 터치 이벤트 | IE 10–11 · macOS Safari 13 이상 · 터치스크린이 없는 기기의 Chrome | `touch*` 리스너를 포인터 이벤트에 등록 |
| 터치 이벤트와 포인터 이벤트 | IE 9 · macOS Safari 13 미만 | `touch*` 리스너 호출 없음 |

버전은 MDN browser-compat-data 기준입니다.

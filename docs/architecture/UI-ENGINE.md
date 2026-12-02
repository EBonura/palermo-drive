# UI Engine Architecture

## Core Modules

- [src/ui/components.js](../../src/ui/components.js):
  - `Component(element)`: Lightweight lifecycle wrapper with `mount(parent)`, `add(...children)`, `update(patch)`, `show()`, `hide()`, `setVisible(visible)`, `enable()`, `disable()`, `setText(text)`, `setValue(value)`, `setState(state)`, `setOptions(options)`, `AbortController`-backed `listen(type, handler, options)`, tracked `setTimeout`/`setInterval`, and idempotent `destroy()`.
  - `UI` factory:
    - **Typography**: `text`, `heading`, `label`, `caption`, `price`, `status`, `counter`, `iconText`
    - **Containers & Layout**: `panel`, `card`, `section`, `box`, `row`, `column`, `grid`, `overlay`, `toolbar`, `scroll`
    - **Controls**: `button`, `iconButton`, `toggle`, `checkbox`, `select`, `slider`, `input`, `colorPicker`, `tabs`, `segmented`
    - **Collections**: `list`, `gridList`, `slot`, `itemCard` (states: `empty`, `available`, `locked`, `purchased`, `selected`, `disabled`, `equipped`)
    - **Indicators**: `progress`, `timer`, `badge`, `meter`, `currency`, `score`
    - **Dialogs & Notifications**: `modal`, `confirm`, `toast`, `tooltip`, `prompt`
  - **Shared Primitives**: `setPressed(element, pressed)`, `buttonMarkup(classes, attributes, label)`, `actionMarkup(classes, attributes, content, space)`, and `UI.keyHint({ keys, text })` for safe keycap-and-label rows.
  - All dynamic text uses `textContent` (never interpolating untrusted strings into `innerHTML`).

- [src/ui/theme.js](../../src/ui/theme.js):
  - `THEMES` (`rosanero`, `midnight`, `sunset`, `high-contrast`), `getThemeTokens(name)`, and `applyTheme(target, name)`.

- [src/ui/screens.js](../../src/ui/screens.js):
  - `ScreenManager` and `createScreenManager()` (`push`, `pop`, `replace`, `clear`, `current`) for lightweight screen/modal stack coordination.

- [tools/ui-demo.html](../../tools/ui-demo.html):
  - Interactive UI Inspector & Component Playground using the real `UI` components, live property controls, theme switcher, and copyable JS/JSON configuration.

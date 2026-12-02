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
  - **Shared Primitives**: `setPressed(element, pressed)`, `buttonMarkup(classes, attributes, label)`, `actionMarkup(classes, attributes, content, space)`.
  - All dynamic text uses `textContent` (never interpolating untrusted strings into `innerHTML`).

- [src/ui/theme.js](../../src/ui/theme.js):
  - `THEMES` lists the four theme names and labels. `applyTheme(target, name)` sets `data-pd-theme` on a screen, component or root element. [Theme palettes](../../src/styles/themes.css)

- [src/ui/screens.js](../../src/ui/screens.js):
  - `ScreenManager` and `createScreenManager()` (`push`, `pop`, `replace`, `clear`, `current`) for lightweight screen/modal stack coordination.

- [tools/ui-demo.html](../../tools/ui-demo.html):
  - Interactive UI Inspector & Component Playground using the real `UI` components, live property controls, theme switcher, and copyable JS/JSON configuration.

## Stylesheet ownership

The game links [src/ui.css](../../src/ui.css). The production build follows its imports, rewrites bundled font URLs, and inlines one stylesheet. The component playground loads the same theme, foundation, and component layers. It has a separate layout for its inspection controls.

| Layer | Responsibility |
| --- | --- |
| Entry and mobile | Startup, WebGL recovery, viewport probes, touch controls and safe-area insets |
| Themes and foundation | Scoped palettes and aliases, fonts, and shared typographic variables |
| Shell, HUD, and screens | Menu and game chrome, instruments, and gameplay screens |
| Components | Styles for the shared UI factory, including state and focus treatments |
| Overlays, Garage, and online | Feature-specific extensions, mounted on demand by the owning module |

Use the `UI` factory for new controls and dialogs and set state with native properties and ARIA attributes where applicable. Add feature selectors to the owning layer. Keep session-driven measurements, such as a slider value or virtual-keyboard viewport, in narrowly scoped custom properties. Theme previews use the same `data-pd-theme` attribute as the game. Opt-in diagnostic HUDs retain their runtime styles so their inspection controls stay outside the default stylesheet.

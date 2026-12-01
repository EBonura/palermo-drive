# Shared UI primitives

`src/ui/components.js` contains small native DOM primitives used alongside the existing game UI. `new Component(element)` retains an element or event target. `listen(type, handler, options)` registers an owned listener; `destroy()` removes all owned listeners and is safe to repeat. `setVisible(boolean)` toggles an element's `hidden` property. `setPressed(element, boolean)` synchronizes `aria-pressed` without rewriting an unchanged value.

The component does not own or remove its element and does not intercept game input. It is not a replacement for the existing menu, garage, HUD, CSS theme or navigation system. Existing CSS custom properties remain the source of the game theme. Open `tools/ui-demo.html` through the development server to try the implemented visibility and pressed-state primitives.

```js
const panel = new Component(element);
panel.listen('click', onClick).setVisible(true);
// When the owning screen is destroyed:
panel.destroy();
```

`buttonMarkup(classes, attributes, label)` renders the existing compact game button. Pass `null` for no extra class and supply already escaped label content. The garage uses it for navigation and purchase actions; mission confirmation uses it for action buttons. The caller retains event delegation and focus ownership.

```js
const html = buttonMarkup('drive gx-go', 'data-gx="next"', 'Next');
```

`actionMarkup(classes, attributes, content)` wraps existing localized button content without changing its nested markup. Menu back actions use this variant; `buttonMarkup` adds the standard single-line label wrapper. Both leave event dispatch and focus to the owning screen.

# Palermo Drive — Unified Input & Control Engine

## Architecture
- `assets/input/input-profiles.json`: Declarative device profiles (`keyboard`, `mouse`, `touch`, `gamepad`), contexts with priority & propagation rules, and default action bindings.
- `src/input/config.js` (`InputConfig`): One-time JSON validation, `localStorage` persistence (`rebindAction`, `resetAction`, `resetDefaults`, `exportConfig`, `importConfig`, `getBindingHint`).
- `src/input/gamepad-driver.js` (`GamepadDriver`): Zero-allocation polling, dead zones, response curves, analog triggers/sticks, and `rumble()`.
- `src/input/gesture-recognizer.js` (`GestureRecognizer`): Pointer Events (`tap`, `doubleTap`, `longPress`, `swipe`, `drag`, `pinch`, `wheel`) with `pointerId` tracking and `pointercancel` cleanup.
- `src/input/virtual-controls.js` (`VirtualJoystick`, `VirtualLookSurface`): Pure logical primitives for virtual controls.
- `src/input/input-engine.js` (`InputEngine`): Context stack, Action System (`on`, `isPressed`, `getValue`, `getAxis`, `simulate`, `getBindingHint`, `getBindingInfo`, `releaseAll`), and `tick(dtMs)`.

## Integration Plan for `0a37879`
1. **Main Loop (`src/main.js`)**: Instantiate `new InputEngine().mount(window)`, call `input.tick(dt * 1000)` once per frame, and switch `input.setContext('drive' | 'onFoot')` in `setOnFoot()`.
2. **Vehicles (`src/vehicles/vehicle.js`, `vehicle-air.js`, `horn.js`)**: Read `input.getValue('accelerate' | 'brake')`, `input.getAxis('steerRight', 'steerLeft')`, `input.isPressed('handbrake' | 'nitro' | 'fly' | 'horn' | 'wheelie')`.
3. **UI & Screens (`src/ui.js`, `garage-ui.js`, `startmap.js`)**: Push/pop `'menu'`, `'garage'`, `'map'`, and `'dialog'` contexts on open/close; use `input.getBindingHint(action)` for dynamic prompts.
4. **Touch & Gamepad (`src/mobile.js`, `src/gamepad.js`)**: Route touch pads via `input.setVirtualInput(token, value)` and replace duplicate gamepad polling with `input.gamepad`.

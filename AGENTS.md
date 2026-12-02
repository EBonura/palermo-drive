# Palermo Drive — Agent & Engineering Guidelines

## Scope & Branching
- Active integration branch: `feature/gameplay-e-diagnostica`.
- Never merge, rebase, or push to `main` without explicit user authorization.
- Make incremental local commits for coherent, verified changes; never push without explicit user approval.
- Preserve pre-existing uncommitted user edits (e.g. `src/startmap.js`).
- Keep temporary screenshots, logs, scratch scripts (`_temp-*.mjs`), and benchmarks out of Git and out of `tools/tests/`.

## Language & Content
- All new code identifiers, classes, functions, comments, JSON keys, technical docs, and commit messages must be in **English**.
- Preserve all **Italian and Sicilian** in-game strings, dialogues, street names, and license plates.

## Architecture & Preservation Invariants
- Preserve all 490 player vehicle rig configurations (`tools/tests/player-vehicle-rigs.mjs`), 21 historical traffic presets (`tools/tests/traffic-presets.mjs`), 174 pedestrian variants (`tools/tests/pedestrian-cast.mjs`), 2,910 fallback poses (`tools/tests/pedestrian-fallback.mjs`), 47 start locations, 265 monument descriptors, 1,123 world files, and core binary integrity unless explicitly authorized.
- Prefer data-driven JSON profiles and shared engines (`src/ui/`, `src/interaction-engine.js`, `src/mission-engine.js`, `src/audio-profiles.js`, `src/character-engine.js`, `src/building-engine.js`, `src/texture-engine.js`, `src/vehicles/moving-parts.js`, `src/vehicles/appearance-engine.js`). Do not introduce parallel engines.
- Use `textContent` (never unescaped `innerHTML`) for dynamic/remote UI text.
- Use reference-counted registries (`createMaterialRegistry`, `acquireDecalTexture`/`releaseDecalTexture`) so shared GPU resources are never disposed while referenced.

## CSS & UI
- Keep static presentation in the shared stylesheets and use the existing `src/ui/` components for common controls. Register game styles through the HTML stylesheet entry points so the production build can bundle them together.
- Express visual variants and visibility with component classes, native attributes or existing state attributes. Set CSS custom properties from JavaScript only for values that change at runtime, such as measured coordinates, progress or user-selected colors.
- Keep theme values in CSS custom properties and reuse semantic tokens in new rules. Scope screen-specific rules and keep responsive exceptions with the component or layout they affect.
- Preserve visible keyboard focus, touch targets, safe-area insets and reduced-motion behavior. Check compact landscape and portrait as well as desktop before removing a layout or style rule.
- Check markup, CSS and JavaScript for dynamically assigned classes before deleting selectors. Verify static style migrations in Chrome against the same UI states, viewport and input method.

## Resource Loading
- Reuse the existing world scheduler, worker pool and resource ownership rules for streaming. Coalesce equivalent pending work and preserve independent subscribers when cancelling requests.
- Check the production dependency graph and browser requests before treating a dynamic import as deferred. Measure first use as well as startup, and keep decoded and GPU resources under their owning cache or lifecycle.
- Keep the initial menu interactive without importing the street runtime. Reuse shared menu markup and validated settings. Measure menu interaction, mode selection to first playable frame, and nearby world completion as separate milestones.
- Gate the first playable frame on terrain, road and nearby collision readiness at the final spawn position. Use observed demand to schedule optional assets and respect the existing ownership and eviction rules.

## Verification
- Run targeted Node tests (`node tools/tests/<name>.mjs`), Python tests (`python -m unittest discover -s tools/tests -p "test_*.py"`), and production build (`node tools/build/build.mjs`) after changes.
- Never claim a test or build passed while it is still running or if an environment blocker prevented execution; document blockers honestly.

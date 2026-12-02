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

## Verification
- Run targeted Node tests (`node tools/tests/<name>.mjs`), Python tests (`python -m unittest discover -s tools/tests -p "test_*.py"`), and production build (`node tools/build/build.mjs`) after changes.
- Never claim a test or build passed while it is still running or if an environment blocker prevented execution; document blockers honestly.

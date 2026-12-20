# Original character lab

The standalone creator and the local player share the Original model, clothing, rig and choreography in `src/player/character/`. The lab has its own controls, stage and vehicle. Open the built creator.html locally, switch between looks during a clip, rotate to profile, and export a GLB. The JSON save uses Garage appearance IDs plus lab-only clothes, braces and tattoos.

## Controls

- Lapa opens paused. Press Play for a full ride or pick Enter, Drive, Exit or Bail out. Switch sides, remove the roof and doors with Cutaway or steer in Drive. Auto restores the handlebar animation. Game pace shortens entry to 1.55 seconds, exit to 1.35 and the roll to 1.15. Toggle it off for the original inspection timing. Walking and driving speeds stay the same. Use the slider, speed menu and frame buttons for contact checks.
- Movement previews 14 clips plus the rest pose. Drag to orbit and pinch or scroll to zoom. The face button follows the head. Escape closes the expanded preview.
- Free play starts beside the last selected door. WASD or arrows walk and turn. Hold Shift to run, use Space to jump. E near a door boards the Lapa. Accelerate, reverse and steer with the same keys. Space brakes. E while stopped gets out, above 1.6 m/s it triggers a rolling exit. Touch buttons support simultaneous steering and acceleration. Chase camera follows your heading until you drag the view.
- Ink offers four full sets with matching wraps for both arms, knuckles, legs and neck. Choose individual limbs to mix sets. Clothing masks the underlying tattoos.
- Change outfits at any time. Save look writes to this browser. Export look saves a portable JSON. GLB contains the character and movement clips only. The vehicle interactions solve arm and leg positions against live anchors, so they run in the lab and game and are omitted from the export.

The practice area has a bounded walking floor, simulated driving motion and no city physics. The hand is a single piece. Some close contact poses can intersect the handle slightly.

## Build and verify

From the repository root with tools/build dependencies installed, run `node tools/character-lab/build.cjs`. An optional argument specifies an alternate node_modules directory. The browser bundle is generated locally. verify.mjs checks mesh attributes and the 512-triangle ceiling. The compatibility reference is assets/peds/lpc/driver/driver.json.

Run `CHROME_PATH=/path/to/chrome node tools/character-lab/smoke.cjs` after building for the keyboard and touch checks. The same optional node_modules argument works here.

## What to test next

1. Use one near player on foot to test idle, walking and direction changes. Derive gait phase from distance. Check feet, long hair and skirts, including transitions.
2. Match the slap preview to src/sciarra/slap.js (110 ms contact, 340 ms swing). Keep hit tests, knockback and movement in simulation. Test a contact reaction, dodge, fall and recovery against the existing Sciarra lift and roll signals. These motions still need authoring.
3. Seat is a generic pose. Cars, bikes and buses need different hand and foot targets. Keep the existing seated and distant sprites until fit and frame time are verified.
4. Measure a single skinned player, then a small group on mobile. Preserve the current multiplayer wire format and avoid sending joint transforms. The new lab-only outfits would need separate versioning before online use.

The Palermo designs are original drawings informed by the public style descriptions of Golden Boys Tattoo (https://www.goldenboystattoo.it/) and Giuko (https://giukotattoostudio.it/). Neither studio provided artwork or endorsements.

## Facci di Palermo

Build an offline preview with `node tools/character-lab/build-faces.cjs`. Open `/tmp/Facci-di-Palermo.html` or pass an output path. Run `tools/release/withbrowser.sh node tools/character-lab/face-smoke.cjs` for the default path.

The portrait painter is opt-in. One 512 × 1024 texture includes 16 frames beneath the regular 512 × 512 sheet. A frame change redirects 60 UV pairs on the two front panels. If the head loft changes, check the segment indices in expressions.js. Gameplay and crowds still use the regular atlas. This lab measures mesh cost for a single actor and does not measure mobile crowd performance.

# Original character lab

This is a standalone prototype. The shipped driver still uses 2D sprite sheets. No game runtime imports these files. Open the built creator.html locally, switch between looks during a clip, rotate to profile, and export a GLB. The JSON save uses Garage appearance IDs plus lab-only clothes, braces and tattoos.

## Build and verify

From the repository root with tools/build dependencies installed, run `node tools/character-lab/build.cjs`. An optional argument specifies an alternate node_modules directory. The browser bundle is generated locally. verify.mjs checks mesh attributes and the 512-triangle ceiling. The compatibility reference is assets/peds/lpc/driver/driver.json.

## What to test next

1. Use one near player on foot to test idle, walking and direction changes. Derive gait phase from distance. Check feet, long hair and skirts, including transitions.
2. Match the slap preview to src/sciarra/slap.js (110 ms contact, 340 ms swing). Keep hit tests, knockback and movement in simulation. Test a contact reaction, dodge, fall and recovery against the existing Sciarra lift and roll signals. These motions still need authoring.
3. Seat is a generic pose. Cars, bikes and buses need different hand and foot targets. Keep the existing seated and distant sprites until fit and frame time are verified.
4. Measure a single skinned player, then a small group on mobile. Preserve the current multiplayer wire format and avoid sending joint transforms. The new lab-only outfits would need separate versioning before online use.

The Palermo designs are original drawings informed by the public style descriptions of Golden Boys Tattoo (https://www.goldenboystattoo.it/) and Giuko (https://giukotattoostudio.it/). Neither studio provided artwork or endorsements.

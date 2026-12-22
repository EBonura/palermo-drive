// What you hear of yourself out of the vehicle: every step as the animation puts the foot down (src/player/character3d.js counts them), the landing of a jump, and the vehicle's
// door as it opens and shuts. Cues of src/audio/sfx.js. The swimming strokes have their own splash (src/environment/sea.js).
//   const footSound = createFootSound({ car });   footSound.update(avatar, height, playing, wet)   // every frame; height: how far off the ground a jump is, wet: 0..1 the street
import { sfx } from './sfx.js';

export function createFootSound({ car }) {
  let steps = -1, top = 0, open = false;
  return {
    update(avatar, height, playing, wet) {
      if (!avatar) return;
      const n = avatar.steps, door = avatar.doorOpen;
      if (playing && car.onFoot && !car.swim && steps >= 0 && n !== steps && height <= 0.02) sfx(wet > 0.4 ? 'step-wet' : 'step', Math.min(1, 0.45 + Math.abs(car.vf) * 0.07));
      steps = n;
      if (height > 0) top = Math.max(top, height);
      else { if (playing && car.onFoot && top > 0.15) sfx('sf-land', Math.min(1, 0.5 + top * 0.4)); top = 0; }
      if (!open && door > 0.08) { open = true; if (playing) sfx('door-open'); }
      else if (open && door < 0.03) { open = false; if (playing) sfx('door-shut'); }
    },
  };
}

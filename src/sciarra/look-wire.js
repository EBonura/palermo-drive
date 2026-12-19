// The first seven bytes are the original driver's LOOK. Older clients ignore
// bit 55 (braces) and fall back to a plain shirt for the new top IDs.
// The optional four bytes travel separately. A direct relay payload, including
// its opcode, cannot exceed eight bytes.
import { clean, opts, tattoos } from '../player/character/garage.js';
import wardrobe from '../player/character/wardrobe.json' with { type: 'json' };

const FIELDS = [['skin', 'skin', 3], ['eye', 'eye', 2], ['hairCol', 'hairCol', 4], ['hair', 'hair', 5], ['beard', 'beard', 3], ['glasses', 'glasses', 2], ['hat', 'hat', 3], ['hatCol', 'cloth', 5],
  ['top', 'top', 3], ['topCol', 'cloth', 5], ['bottom', 'bottom', 2], ['botCol', 'cloth', 5], ['shoes', 'shoes', 1], ['shoeCol', 'cloth', 5]];
const FLAGS = ['old', 'scarf', 'chain', 'earring', 'tattoo', 'leather'];
export const LOOK_BYTES = 7, INK_BYTES = 4;

// Top indices 0..5 retain their original meaning. 6 and 7 together
// with the following five colour bits leave 64 spare combinations.
const TOPS = ['sugo', 'bomber', 'metal'], COLOURS = 18;
export function packLook(spec, manifest = wardrobe) {
  const s = clean(spec);
  const extra = TOPS.indexOf(s.top);
  const code = extra * COLOURS + manifest.options.cloth.findIndex(o => o.id === s.topCol);
  // Five bits per limb, neck and face. These lists are append-only on the wire.
  let ink = 0;
  for (let i = 0; i < tattoos.length; i++) {
    const key = tattoos[i];
    ink |= opts[key].findIndex(o => o.id === s[key]) << (5*i);
  }
  const out = new Uint8Array(LOOK_BYTES + (ink ? INK_BYTES : 0));
  let at = 0;
  const put = (v, bits) => { for (let i = 0; i < bits; i++, at++) if ((v >> i) & 1) out[at >> 3] |= 1 << (at & 7); };
  put(Math.max(0, manifest.bodies.indexOf(s.body)), 1);
  for (const f of FLAGS) put(s[f] ? 1 : 0, 1);
  for (const [key, list, bits] of FIELDS) {
    if (extra >= 0 && key === 'top') put(6 + (code & 1), bits);
    else if (extra >= 0 && key === 'topCol') put(code >> 1, bits);
    else put(Math.max(0, manifest.options[list].findIndex(o => o.id === s[key])), bits);
  }
  put(s.braces ? 1 : 0, 1);
  if (ink) put(ink, 32);
  return out;
}

export function unpackLook(b, manifest = wardrobe) {
  if (!b || b.length < LOOK_BYTES) return null;
  let at = 0; const get = bits => { let v = 0; for (let i = 0; i < bits; i++, at++) if ((b[at >> 3] >> (at & 7)) & 1) v |= 1 << i; return v; };
  const spec = { v: 1, body: manifest.bodies[get(1)] };
  for (const f of FLAGS) spec[f] = !!get(1);
  let extra = -1;
  for (const [key, list, bits] of FIELDS) {
    const i = get(bits);
    if (key === 'top' && i >= 6) extra = i - 6;
    else if (key === 'topCol' && extra >= 0) {
      const code = 2*i + extra;
      spec.top = TOPS[Math.floor(code / COLOURS)];
      spec.topCol = manifest.options.cloth[code % COLOURS]?.id;
    } else spec[key] = manifest.options[list][i]?.id;
  }
  spec.braces = !!get(1);
  if (b.length === LOOK_BYTES + INK_BYTES)
    for (const key of tattoos) spec[key] = opts[key][get(5)]?.id;
  return clean(spec);
}

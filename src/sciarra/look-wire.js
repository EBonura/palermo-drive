// A player's Autista (the spec of src/garage/driver-compose.js) in 7 bytes, for a Sciarra between players (src/online/sciarra-net.js sends it with the challenge and with the yes,
// src/sciarra/rival-sprite.js draws it). Each choice is its place in the creator's list (assets/peds/lpc/driver/driver.json), packed in bits, low bits first. New choices go at the
// END of a list, or older games read another look; a list that outgrows its bits needs a new message. A place this game does not have reads as the default (cleanSpec).
const FIELDS = [['skin', 'skin', 3], ['eye', 'eye', 2], ['hairCol', 'hairCol', 4], ['hair', 'hair', 5], ['beard', 'beard', 3], ['glasses', 'glasses', 2], ['hat', 'hat', 3], ['hatCol', 'cloth', 5],
  ['top', 'top', 3], ['topCol', 'cloth', 5], ['bottom', 'bottom', 2], ['botCol', 'cloth', 5], ['shoes', 'shoes', 1], ['shoeCol', 'cloth', 5]];   // [the spec's key, its list in manifest.options, bits]
const FLAGS = ['old', 'scarf', 'chain', 'earring', 'tattoo', 'leather'];
export const LOOK_BYTES = 7;   // 1 + 6 + 48 = 55 bits
export function packLook(spec, manifest) {
  const out = new Uint8Array(LOOK_BYTES); let at = 0;
  const put = (v, bits) => { for (let i = 0; i < bits; i++, at++) if ((v >> i) & 1) out[at >> 3] |= 1 << (at & 7); };
  put(Math.max(0, manifest.bodies.indexOf(spec.body)), 1);
  for (const f of FLAGS) put(spec[f] ? 1 : 0, 1);
  for (const [key, list, bits] of FIELDS) { const i = manifest.options[list].findIndex(o => o.id === spec[key]); put(Math.max(0, Math.min((1 << bits) - 1, i)), bits); }
  return out;
}
export function unpackLook(b, manifest) {
  if (!b || b.length < LOOK_BYTES) return null;
  let at = 0; const get = bits => { let v = 0; for (let i = 0; i < bits; i++, at++) if ((b[at >> 3] >> (at & 7)) & 1) v |= 1 << i; return v; };
  const spec = { v: 1, body: manifest.bodies[get(1)] };
  for (const f of FLAGS) spec[f] = !!get(1);
  for (const [key, list, bits] of FIELDS) spec[key] = manifest.options[list][get(bits)]?.id;
  return spec;   // (the caller runs cleanSpec on it)
}

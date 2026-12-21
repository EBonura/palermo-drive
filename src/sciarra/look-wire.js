// The first seven bytes carry the driver's LOOK. Older clients fall back
// to their own default choices for unknown wardrobe indices.
// The optional four bytes travel separately. A direct relay payload, including
// its opcode, cannot exceed eight bytes.
import { clean, opts, tattoos } from '../player/character/garage.js';
import wardrobe from '../player/character/wardrobe.json' with { type: 'json' };

const FIELDS = [['skin', 'skin', 3], ['eye', 'eye', 2], ['hairCol', 'hairCol', 4], ['hair', 'hair', 5], ['beard', 'beard', 3], ['glasses', 'glasses', 2], ['hat', 'hat', 3], ['hatCol', 'cloth', 5],
  ['top', 'top', 3], ['topCol', 'cloth', 5], ['bottom', 'bottom', 2], ['botCol', 'cloth', 5], ['shoes', 'shoes', 1], ['shoeCol', 'cloth', 5]];
// Hair and beard share one byte. Preserve all original pairs and encode
// the extra beards in unused hair slots. Keep this stride fixed on the wire.
const HAIR_STRIDE=22, BASE_BEARDS=8;
const FLAGS = ['old', 'scarf', 'chain', 'earring', 'tattoo', 'leather'];
export const LOOK_BYTES = 7, INK_BYTES = 4;

// The legacy pairs use only 18 of 32 colours. Reuse spare combinations
// instead of sending an optional tattoo packet for clothing or glasses.
// The first 64 top extensions keep their original alternating 6/7 codes.
const TOPS = ['sugo','bomber','metal','sigil','wings','eclipse','linen','waistcoat'], COLOURS = 18;
function escapePair(n,base=6){
  if(base===6 && n<64)return [6+(n&1),n>>1];
  if(base===6)n-=64;
  return [Math.floor(n/14),COLOURS+n%14];
}
function readPair(id,colour,base=6){
  if(base===6 && id>=6)return 2*colour+(id-6);
  if(colour<COLOURS)return -1;
  return (base===6?64:0)+id*14+colour-COLOURS;
}
export function packLook(spec, manifest = wardrobe) {
  const s = clean(spec);
  const extra = TOPS.indexOf(s.top);
  const index=key=>opts[key].findIndex(o=>o.id===s[key]);
  const overrides={hair:index('hair'),beard:index('beard')};
  if(overrides.beard>=BASE_BEARDS){
    const code=(overrides.beard-BASE_BEARDS)*HAIR_STRIDE+overrides.hair;
    overrides.hair=HAIR_STRIDE+(code>>3);
    overrides.beard=code&7;
  }
  if(extra>=0)[overrides.top,overrides.topCol]=escapePair(extra*COLOURS+index('topCol'));
  if(s.broad)[overrides.hat,overrides.hatCol]=escapePair(index('hat')*COLOURS+index('hatCol'));
  if(index('glasses')>=4)[overrides.glasses,overrides.shoeCol]=escapePair((index('glasses')-4)*COLOURS+index('shoeCol'),4);
  if(s.tags)[overrides.bottom,overrides.botCol]=escapePair(index('bottom')*COLOURS+index('botCol'),4);
  // Five bits per limb, neck and face. These lists are append-only on the wire.
  // The two spare high bits are cosmetic flags. Keep the legacy base unchanged.
  let ink = (s.tall ? 1 << 30 : 0) | (s.scar ? 1 << 31 : 0);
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
    put(overrides[key] ?? Math.max(0,manifest.options[list].findIndex(o=>o.id===s[key])),bits);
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
  const raw={};
  for(const [key,list,bits] of FIELDS){
    const i=raw[key]=get(bits);
    spec[key]=(key==='hair'||key==='beard'?opts[key]:manifest.options[list])[i]?.id;
  }
  if(raw.hair>=HAIR_STRIDE){
    const code=(raw.hair-HAIR_STRIDE)*8+raw.beard;
    spec.hair=opts.hair[code%HAIR_STRIDE]?.id;
    spec.beard=opts.beard[BASE_BEARDS+Math.floor(code/HAIR_STRIDE)]?.id;
  }
  for(const [key,col,base] of [['hat','hatCol',6],['top','topCol',6],['glasses','shoeCol',4],['bottom','botCol',4]]){
    const code=readPair(raw[key],raw[col],base);
    if(code<0)continue;
    const id=Math.floor(code/COLOURS);
    spec[key]=key==='top'?TOPS[id]:opts[key][id+(key==='glasses'?4:0)]?.id;
    spec[col]=opts.cloth[code%COLOURS]?.id;
    if(key==='hat')spec.broad=true;
    if(key==='bottom')spec.tags=true;
  }
  spec.braces = !!get(1);
  if (b.length === LOOK_BYTES + INK_BYTES) {
    for (const key of tattoos) spec[key] = opts[key][get(5)]?.id;
    spec.tall = !!get(1);
    spec.scar = !!get(1);
  }
  return clean(spec);
}

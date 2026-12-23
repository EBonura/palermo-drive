// The ground colours of a world tile (tile.gt, tools/colours.py) are a 25 x 25 grid of 20 m cells whose centres stop 10 m short of the border, and each tile knew only its own: the asphalt met at a
// border in two tones, in a straight line across the road (Quattro Canti: 0.60 against 0.97). The build adds one ring of the neighbours' cells, 27 x 27, so both sides come to the same colour.
import fs from 'node:fs';
import path from 'node:path';

const N = 25, FLAT = '88'.repeat(N * N);   // 88: no tint

// at(di, dj): the 25 x 25 string of the tile that far away, FLAT for a tile without colours, undefined where there is no tile
export function ringTint(at) {
  const own = at(0, 0), cell = (s, i, j) => s.substr((j * N + i) * 2, 2), inside = v => Math.max(0, Math.min(N - 1, v));
  let out = '';
  for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) {
    const di = i < 0 ? -1 : i === N ? 1 : 0, dj = j < 0 ? -1 : j === N ? 1 : 0, s = at(di, dj);
    out += s ? cell(s, i - di * N, j - dj * N) : cell(own, inside(i), inside(j));
  }
  return out;
}

export function tintRings(dir) {   // -> tile id -> { t, a } with the ring, or undefined for a tile that needs no colours
  const gts = new Map();
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) {
    const m = fs.readFileSync(path.join(dir, f), 'utf8').match(/"gt": ?(\{[^{}]*\})/);
    gts.set(f.slice(0, -5), m ? JSON.parse(m[1]) : {});
  }
  return id => {
    const [i, j] = id.split('_').map(Number), out = {};
    for (const grp of ['t', 'a']) {
      const at = (di, dj) => { const g = gts.get((i + di) + '_' + (j + dj)); return g && (g[grp] || FLAT); };
      const s = ringTint(at);
      if (/[^8]/.test(s)) out[grp] = s;
    }
    return out.t || out.a ? out : undefined;
  };
}

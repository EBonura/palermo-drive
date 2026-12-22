// La Cala, the edge of the quay. The map calls it a retaining wall, so a metre of dark masonry stood between the promenade and the boats. The photos (Mapillary 680594626576884, 461911248210864,
// 967464554027753) show an open quay: paving, a stone edge, bollards. src/city/quays.js draws that edge and stops the lapa there, so the walls along it only have to go. The boats: src/props/yard-props.js.
import * as THREE from 'three';

const EDGE = [[[500, -493], [495, -482], [490, -462], [490, -445], [492, -430]], [[493, -426], [500, -409], [512, -390], [523, -380]], [[526, -377], [543, -368], [572, -363], [607, -369]],
  [[611, -371], [640, -388], [662, -415], [689, -450], [709, -489], [714, -493]], [[718, -495], [752, -516], [784, -536], [827, -530]], [[546, -543], [513, -510], [500, -493]], [[671, -686], [611, -629]], [[792, -816], [799, -795], [784, -790], [741, -750]]];
const near = (x, z) => EDGE.some(l => l.some(([ax, az], i) => { const b = l[i + 1]; if (!b) return false; const dx = b[0] - ax, dz = b[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 3; }));
const clearFences = f => (f || []).filter(o => { if (o.k !== 'r') return true; for (let i = 0; i < o.p.length; i += 2) if (!near(o.p[i], o.p[i + 1])) return true; return false; });
export const CALA_QUAY = [['0_-1', 250, -250], ['1_-1', 750, -250], ['1_-2', 750, -750]].map(([key, x, z]) => ({ name: 'La Cala quay ' + key, x, z, radius: 10, skipIds: [], clearFences, build: () => new THREE.Group() }));

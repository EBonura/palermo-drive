// Wall looks for the port boundary on Via Francesco Crispi (outskirts pass, lane ovest, 12 Dec 2026), read by src/walls/wall-looks.js.
// Mapillary 183294110412667, 154517537052026 (2019-2021, Via Crispi heading north, port on the right): the port is closed off by a low grey concrete kerb wall with a dark grey/green metal
// panel fence above it, about 2.5 m in all, with a pavement in front and plane trees; 493647328497413 (the Esso corner, same fence, gate leaf in the same panels), 5069971209752264
// (a plain grey sheeted hoarding along a building site on the same side). The map draws these as 2.1 to 2.6 m rubble walls (tall tan stone in the game).
// Not verified: where the hoarding stops and the permanent fence starts, the gates (they stay closed lines), the stretch south of Via Emerico Amari (a green mesh fence on the photos).
const PORT_FENCE = { h: 0.85, th: 0.3, ly: 'n', col: '#a6a39a', coping: '#bdb9ae', rail: { s: 2, h: 1.6 } };
export const PORTO_AREAS = [
  { name: 'Via Crispi port fence', box: [-192, -2010, 60, -1480], look: PORT_FENCE, force: 1 },
];

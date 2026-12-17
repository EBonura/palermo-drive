// Via Principe di Scalea, Mapillary 512560016448034 looking southeast.
// Match only the road-facing spans of existing CTR garden enclosures.
// The west side has open ironwork over a shaded masonry plinth. The
// opposite gardens have a deep clipped hedge. Heights are estimates.
const iron = { h: 1.08, th: .34, ly: 'm', col: '#a9a394', rail: { s: 2, h: 1.2 } };
const clipped = { h: 2.55, th: .46, ly: 'v', col: '#b2be95' };
export const SCALEA_STRETCHES = [
  { name: 'Scalea, west 1', line: [-2862.6, -9121.8, -2927.2, -9193.3], look: iron },
  { name: 'Scalea, west 2', line: [-2843.4, -9100.4, -2862.1, -9121.3], look: iron },
  { name: 'Scalea, west 3', line: [-2822.2, -9076.7, -2838.7, -9095.2], look: iron },
  { name: 'Scalea, east 1', line: [-2892.1, -9176.2, -2818.8, -9096.9], look: clipped },
  { name: 'Scalea, east 2', line: [-2818.8, -9096.9, -2780.9, -9054.1], look: clipped }
];

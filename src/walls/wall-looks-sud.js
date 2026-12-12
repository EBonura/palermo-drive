// Outskirts, lane sud (12 Dec): the grove walls of the Bonagia and Brasca roads. Mapillary 1169766067131224, 994961141310744 (Via Brasca, 2014 to 2018: both sides are walls of dark grey-brown tufa
// ashlar in courses, about 3 m, rough rubble tops, wire or a hedge above, the road between them narrow), 2073377076136644 (Via Bonagia: the same stone, lower, with a clipped hedge on top).
// The lines are the mapped walls (world/tiles fences) that lie within 14 m of those roads; src/walls/wall-looks.js adds them to its STRETCHES. Not verified: the stretches the survey never mapped
// (the real walls run unbroken along most of Via Brasca, the map has only some of them), the wire on top.
export const GROVE_TUFA = { h: 2.7, th: 0.5, ly: 'r', col: '#b0a794', coping: '#7a7466' };
export const SUD_STRETCHES = [
  { name: 'Via Brasca, grove wall', line: [1916.0, 3026.7, 1909.2, 3020.0], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1776.3, 3177.7, 1770.4, 3172.0], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1789.6, 3201.1, 1781.0, 3190.4], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1701.5, 3216.5, 1695.9, 3220.6, 1697.8, 3230.3, 1698.0, 3234.5, 1700.5, 3245.0, 1739.7, 3207.4, 1745.8, 3202.7], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1688.6, 3268.2, 1703.1, 3286.2], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1621.0, 3313.5, 1634.9, 3302.1, 1635.8, 3299.2, 1636.4, 3298.5], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1640.3, 3296.7, 1643.4, 3296.8, 1658.5, 3285.0, 1689.1, 3257.8, 1695.1, 3251.0, 1697.5, 3249.0], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1658.2, 3303.8, 1654.6, 3304.3, 1647.5, 3309.1, 1645.4, 3304.1, 1648.7, 3301.3], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1643.4, 3309.6, 1647.6, 3317.2, 1661.2, 3307.7], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1638.7, 3309.9, 1530.2, 3387.7], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1500.0, 3398.8, 1549.3, 3364.4], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1500.0, 3409.3, 1526.4, 3390.5], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1500.0, 3425.6, 1491.4, 3414.3], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1401.7, 3464.3, 1403.4, 3464.0, 1407.8, 3462.2, 1439.5, 3442.5], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1440.5, 3441.7, 1463.2, 3424.5, 1500.0, 3398.8], look: GROVE_TUFA },
  { name: 'Via Brasca, grove wall', line: [1438.8, 3423.2, 1443.3, 3430.4, 1451.6, 3425.2, 1447.9, 3417.7, 1438.8, 3423.2], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [137.5, 4000.0, 137.9, 4000.6, 142.4, 4001.3, 147.6, 4000.7, 149.2, 4000.0], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [202.9, 4179.0, 255.6, 4274.3], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [278.6, 4320.4, 284.5, 4333.5, 291.1, 4351.8], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [288.1, 4366.8, 281.5, 4372.0], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [277.0, 4270.8, 263.7, 4276.5], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [133.1, 3992.6, 137.5, 4000.0], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [72.1, 3972.6, 85.4, 3997.0], look: GROVE_TUFA },
  { name: 'Via Bonagia, grove wall', line: [-181.0, 3221.2, -168.3, 3213.4, -139.6, 3265.7, -139.9, 3266.5], look: GROVE_TUFA },
];

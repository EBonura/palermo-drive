// Two stretches of road by the sea whose edge is planted (src/props/coast-banks.js) and set with stones and palms (src/landmarks/lmc-out-banks.js), as plain numbers, from the map.
import { shoreLine } from '../geometry/shore-line.js';
// Via Monte Ercta under the cliff of Monte Pellegrino at the Addaura, southwards: metres d > 0 of at(s, d) are on the mountain side
export const ERCTA = shoreLine([[-1965.5, -8695.5],[-1961.4, -8661.7],[-1957.9, -8632.2],[-1953.4, -8608.6],[-1938.7, -8566.2],[-1934.9, -8555.6],[-1933, -8547.5],[-1931.6, -8538.5],[-1930.9, -8529.3],[-1932.1, -8500],[-1934.3, -8449.4],[-1936, -8402.1],[-1935.2, -8390.3],[-1934.9, -8386.5],[-1934, -8375.5],[-1930.6, -8359.3],[-1925.4, -8340.8],[-1908.7, -8294.2],[-1882.1, -8224.3],[-1872.5, -8200.6],[-1863.3, -8181.4]]);
// the garden along Via Messina Marine at Romagnolo, southwards, on the line of the map's fence: d < 0 is towards the beach
export const ROMAGNOLO = shoreLine([[2693.6, 1297.6],[2718.3, 1312.4],[2786.6, 1350.5],[2822.7, 1369.1],[2919.1, 1410.9]]);

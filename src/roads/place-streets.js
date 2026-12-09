// Squares and piazzali that OSM leaves without a name, so the street card of the HUD (src/main.js) has none there: [name, x0, z0, x1, z1, width] in game metres.
// The card takes the nearest street minus half its width, so a wide segment owns the whole square while the streets around keep their own names.
export const PLACE_STREETS = [
  ['Piazzale Castronovo', -5896, -2199, -5828, -2214, 22],   // Borgo Nuovo, the square at the top of Via Comiso under Monte Cuccio (a player's own street, 6 Dec); its case popolari are in src/landmarks/lmc-piazze.js
];

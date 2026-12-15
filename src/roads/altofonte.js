// Via Altofonte crosses under OSM way 35172970 twice. This river viaduct
// has no baked road-crossing stations. Use these metres along its deck
// for the pier clearance test only, never to lift or carve the deck.
const CROSSINGS = [735.33, 835.40];
export const altofonteCrossings = id => id === 'b35172970' ? CROSSINGS : null;

// The ground asphalt was cut out along the deck. Join the existing edges
// with a 6.4 m ribbon around the bends of the lower road. Keep this in
// the asphalt pass so it cannot reseed parked cars or street furniture.
const PATCH = [
  [[-3320.7,4156.2, -3317.3,4165.2, -3315.6,4160.3, -3309.5,4155, -3311.9,4148.5]],
  [[-3310.8,4147.4, -3308.4,4154, -3306,4151.9, -3307.5,4144.6]],
  [[-3289.7,4240.6, -3288.4,4242.1, -3285.2,4250.7, -3271.3,4256, -3274.4,4247.9, -3283.5,4244.4]],
  [[-3273.8,4248.2, -3272.4,4251.8, -3270.3,4252.2, -3271.5,4249]],
];
export const altofonteAsphalt = (x, z) => x === -3500 && z === 4000 ? PATCH : null;

// What the vehicle byte of the info frame (src/online/wire.js) says beyond the Garage's list: on foot, or a street vehicle taken from the traffic.
// The relay passes the byte through without reading it (relay-worker/src/proto.rs), and a game from before turns any value it does not know into
// the lapa, so this needs no change on the relay. The list only grows at the end: a code must mean the same model in every version of the game.
//   0 .. VEHICLES.length - 1   a Garage vehicle (src/garage/garage.js), as before
//   128 + i                    STREET_MODELS[i], with the livery byte its colour packed as RGB 3-3-2
//   255                        on foot
export const FOOT = 255, STREET_BASE = 128;
export const STREET_MODELS = ['panda', 'punto', 'smart', 'taxi', 'van', 'bus', 'vespa', 'vespaB', 'apePick', 'apeCrate', 'apeFood', 'apeFrutta', 'apeSfincione',
  'carrozza', 'carrozzaTour', 'carretto', 'polizia', 'carab', 'apePol', 'monopattino', 'teamBus',
  'city-micro', 'modern-hatch', 'compact-suv', 'station-wagon', 'urban-coupe', 'delivery-minivan', 'busOld', 'tourCoach',
  'bummularu', 'bummularuB', 'apeBummuli', 'urban-scooter', 'sport-scooter', 'delivery-scooter', 'naked-moto', 'sport-moto', 'classic-moto',
  'city-bike', 'mountain-bike', 'trekking-bike', 'urban-e-scooter', 'commuter-e-scooter'];
export const streetCode = model => { const i = STREET_MODELS.indexOf(model); return i < 0 ? -1 : STREET_BASE + i; };
export const streetModel = code => code >= STREET_BASE && code < STREET_BASE + STREET_MODELS.length ? STREET_MODELS[code - STREET_BASE] : null;
// a colour (0xRRGGBB) in one byte and back: enough to tell a red Punto from a white one
export const packColor = hex => ((hex >> 21) & 7) << 5 | ((hex >> 13) & 7) << 2 | ((hex >> 6) & 3);
export const unpackColor = b => { const r = (b >> 5) & 7, g = (b >> 2) & 7, bl = b & 3; return (Math.round(r * 255 / 7) << 16) | (Math.round(g * 255 / 7) << 8) | Math.round(bl * 255 / 3); };

export function vehicleTypeForStreetModel(model) {
  if (/^(vespa|vespaB|bummularu|bummularuB)$/.test(model)) return 'vespa';
  if (/motorino|monopattino|e-scooter|-bike$/.test(model)) return 'motorino';   // (the electric scooters and the bicycles of the traffic's two-wheelers)
  if (/-moto$/.test(model)) return 'vespa';
  if (/scooter/.test(model)) return 'scooterone';
  if (/^(ape|apetaxi|apePick|apeCrate|apeFrutta|apeSfincione|apeFood|apePol|apeBummuli)$/.test(model)) return 'calessino';
  if (/^(bus|busOld|teamBus|tourCoach)$/.test(model)) return 'autobus';   // a bus drives as a bus (it drove as the Lapa 50: the owner, 5 December 2026, "it drives like an elongated car")
  if (model === 'van') return 'lapa50';
  return 'tascia';
}

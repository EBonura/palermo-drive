// Hooks for the on-foot slap (src/main.js slapContact and the Tempiesta) that other modules fill in: the civic offences (src/jobs/job-civic.js) and the on-foot fun
// (src/jobs/job-foot.js) put their own targets in front of the crowd's, so the offender, his car or a steamed-up car on Monte Pellegrino is the one that gets the hand.
//   strikeHooks: fn(x, z, fx, fz, heavy) -> the point hit ({ x, y, z }) or null. heavy: the Cafuḍḍa is Timpulata or more (cars fly).
//   aroundHooks: fn(x, z, range) -> how many it slapped (the Tempiesta, all round the player).
// A hook that has nothing alive returns at once: these run only on a slap.
export const strikeHooks = [];
export const aroundHooks = [];

// The money numbers in one place, so they can be tuned without searching (the owner's rework of 22 Nov, from the play log of the 48 hours before).
//   PAY_X          every mission payout (fares and their tips, food, the rave, the dump, the horns, the pubs, race prizes) is its old value times this
//   HIT            euro for a person knocked over and for a car sent flying; HIT_GAP seconds is the least time between two hit rewards (caps farming)
//   FINE_PER_LEVEL the police fine when busted, euro per level 1..5 (never more than the wallet holds)
//   TIER_PRICE     what a Garage upgrade costs by its tier in the tree (src/garage/garage.js TREES), tier 0 is stock
//   GANG_LOSS      what a gang block takes, by the area's level 1..5: [share of the wallet, least euro, most euro] (src/city/danger.js)
export const PAY_X = 3;
export const HIT = { knock: 0.25, yeet: 1 }, HIT_GAP = 1;   // 1 s since 22 Nov (was 3, the owner wanted them more often); a car sent flying doubled to 1 euro the same day (the owner): at most 1 euro a second, about 60 a minute flat out
export const FINE_PER_LEVEL = 5;
export const GANG_LOSS = [[0, 0, 0], [0.04, 2, 8], [0.08, 3, 15], [0.12, 5, 30], [0.2, 8, 60]];
export const TIER_PRICE = [0, 15, 30, 50, 80];   // the upgrade trees (the owner, 5 December 2026): a full forked tree is 305, a line of four 175

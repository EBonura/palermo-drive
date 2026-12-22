// The money numbers in one place, so they can be tuned without searching (the owner's rework of 22 Nov, from the play log of the 48 hours before).
//   PAY_X          every mission payout (fares and their tips, food, the rave, the dump, the horns, the pubs, race prizes) is its old value times this
//   HIT            euro for a person knocked over and for a car sent flying; HIT_GAP seconds is the least time between two hit rewards (caps farming)
//   FINE           the police fine when busted, per level 1..5: a share of the wallet, with a least and a most in euro (never more than the wallet holds); fine(level, cash) works it out
//   PEN            what the La Penna brothers ask for a pen: a share of the wallet between a least and a most; penPrice(cash) works it out (src/events/event-penna.js)
//   SHOW_CAP       how many show-off payouts there can be in a minute (src/progress/show-off.js)
//   TIER_PRICE     what a Garage upgrade costs by its tier in the tree (src/garage/garage.js TREES), tier 0 is stock
//   GANG_LOSS      what a gang block takes, by the area's level 1..5: [share of the wallet, least euro, most euro] (src/city/danger.js)
export const PAY_X = 3;
// Every ride is paid by its length, here and nowhere else: a call-out and so much a metre, times PAY_X, to the half euro. per: metres for a base euro (an urgent run pays more a metre than a
// taxi, since one in four is late), flat: the call-out (short rides take as long to find and board as long ones), risk: a load that can be lost on the way
export const ridePay = (len, { per = 110, flat = 6, risk = 1 } = {}) => Math.round((flat + len / per) * PAY_X * risk * 2) / 2;
export const URGENT_RIDE_PAY = { per: 90 }, NIGHT_RIDE_PAY = { per: 100, flat: 7 };
// the balancing round of 11 December 2026 (from the play log since launch): flat out, cars sent flying paid 60 euro a minute against the 15 a minute of a mission, so a car pays what a person does and a hit pays every 2 s: 7.50 a minute at most
export const HIT = { knock: 0.25, yeet: 0.25 }, HIT_GAP = 2;
export const FINE = { share: 0.05, min: 5, max: 150 };   // 5% of the wallet per level, at least 5 euro a level, 150 at most (it was a flat 5 a level, which a full wallet did not feel)
export const fine = (level, cash) => Math.round(Math.max(0, Math.min(cash, FINE.max, Math.max(FINE.min * level, FINE.share * level * cash))));
export const PEN = { share: 0.2, min: 10, max: 80 };   // a fifth of the wallet, between 10 and 80 euro (a third up to 150 cost more than any arrest or lost Sciarra, and seven players in ten do not get away)
export const penPrice = cash => Math.round(Math.max(PEN.min, Math.min(PEN.max, PEN.share * Math.max(0, cash))));
export const SHOW_CAP = 3;   // was 6: with top Style, stunts paid some 50 euro a minute
export const GANG_LOSS = [[0, 0, 0], [0.04, 2, 8], [0.08, 3, 15], [0.12, 5, 30], [0.2, 8, 60]];
export const TIER_PRICE = [0, 15, 30, 40, 60];   // the upgrade trees (the owner, 5 December 2026): a full forked tree is 245, a line of four 145

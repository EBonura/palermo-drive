import { DISTRICTS } from './sfida-rules.js';
import { perks, winPay } from './skills.js';

// One roll per street encounter. A group shares its lead fighter's tier,
// including reinforcements. Keep extremes rare and within two steps.
const weights = [
  [75, 23,  2,  0,  0],
  [18, 65, 15,  2,  0],
  [ 2, 16, 64, 16,  2],
  [ 0,  2, 15, 65, 18],
  [ 0,  0,  2, 23, 75],
];
export function rollOpponent(base, random = Math.random) {
  let ticket = Math.floor(random() * 100);
  const row = weights[base - 1];
  for (let i = 0; i < row.length; i++) {
    ticket -= row[i];
    if (ticket < 0) return i + 1;
  }
  return base;
}

const it = ['Facile', 'Alla pari', 'Impegnativo', 'Difficile', 'Estremo'];
const en = ['Easy', 'Even', 'Challenging', 'Hard', 'Extreme'];
const colours = ['#a9dfa0', '#8cdeec', '#ffda77', '#ffa170', '#ff7994'];

export function opponentGuide(level, english, own = perks().lv) {
  const gap = DISTRICTS[level - 1].recommended - own;
  const risk = gap <= -1 || level === 1 ? 0 : gap <= 0 ? 1 : gap <= 1 ? 2 : gap <= 3 ? 3 : 4;
  const label = (english ? en : it)[risk];
  const pay = winPay(1, level);
  const reward = (english ? 'Win €' : 'Vittoria da €') + pay + (english ? '+' : '');
  return { label, colour: colours[risk], reward };
}

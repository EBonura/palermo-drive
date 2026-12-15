// The pips describe the place. Only the assessment follows the player's stats.
import { DISTRICTS } from './sfida-rules.js';
import { perks, winPay } from './skills.js';

const it = ['Facile', 'Alla pari', 'Impegnativa', 'Difficile', 'Estrema'];
const en = ['Easy', 'Even', 'Challenging', 'Hard', 'Extreme'];
const colours = ['#a9dfa0', '#8cdeec', '#ffda77', '#ffa170', '#ff7994'];

export function districtGuide(level, english, own = perks().lv) {
  const recommended = DISTRICTS[level - 1].recommended;
  const gap = recommended - own;
  const risk = gap <= -1 || level === 1 ? 0 : gap <= 0 ? 1 : gap <= 1 ? 2 : gap <= 3 ? 3 : 4;
  const label = (english ? en : it)[risk];
  const pay = winPay(1, level);
  const fight = english ? label + ' Sciarra' : 'Sciarra ' + label.toLowerCase();
  const reward = (english ? 'Win €' : 'Vittoria da €') + pay + (english ? '+' : '');
  return { recommended, label, colour: colours[risk], fight, reward };
}

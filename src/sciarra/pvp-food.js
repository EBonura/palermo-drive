// The peer owns its inventory. Replay its item effects against confirmed HP,
// never against the opponent bar (that bar includes speculative hits).
import { CODES, eat, foodTurn, initFood } from './spisa-rules.js';

export function remoteMeal(max, glasses, heavy) {
  if (glasses > 6 || heavy > 3) return null;
  const d = {you:{pac:max,max,sciatu:0}, foes:[{weak:0}]};
  initFood(d,0,glasses,heavy,true);
  return d;
}

export function replayItem(remote, packet, hp) {
  const [,code,uses,reported,glasses] = packet;
  const id=CODES[code], y=remote.you;
  if (!id || uses!==y.food.uses+1) return null;
  // The opponent's live breath is private. Zero provides the maximum
  // possible refill credit without assuming how much they actually had.
  y.pac=hp; y.sciatu=0; remote.foes[0].weak=0;
  const cost=eat(remote,id);
  if (cost===null || y.pac!==reported || y.food.glasses!==glasses) return null;
  return {id,cost,weak:remote.foes[0].weak,breath:y.sciatu};
}

export function replayTurn(remote,hp,attack) {
  const y=remote.you;
  y.pac=hp; y.sciatu=0;
  foodTurn(y,attack);
  return y.pac;
}

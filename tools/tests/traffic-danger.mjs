import assert from 'node:assert/strict';
import { crossingBrake, debrisBrake } from '../../src/traffic/priority.js';
import { createGraph } from '../../src/traffic/traffic-graph.js';

// A crossing vehicle reaches the lane in one second, just as our bumper does.
for (const side of [-1, 1]) {
  const brake = (across, range=14) => crossingBrake(range, side*12, 10, side*across, 4, 2, 10);
  assert(brake(-10)>4);
  assert.equal(brake(-30),0); // clear before we get there
  assert.equal(brake(-3),0); // we pass before it enters
  assert.equal(brake(10),0);
  assert.equal(brake(0),0);
  assert.equal(brake(-10,40),0);
}
const v={ty:{L:4,W:2},route:[{}],x:0,z:0,v:12};
const debris = (x,z,t=1) => debrisBrake(v,0,1,{x,z,speed:20},t);
assert.equal(debris(0,8),4);
assert.equal(debris(0,8,.25),2);
assert.equal(debris(0,8,0),0);
assert.equal(debris(0,-8),0);
assert.equal(debris(4,8),0);
assert.equal(debris(0,28),0);
v.route[0].br=1;
assert.equal(debris(0,8),0);

const graph=createGraph();
function road(id,k,p,o=0) {
  const tile=graph.addTile(id,[{k,p,w:7,o}],0,0);
  assert(graph.stepTile(tile,100));
  return tile.edges[0];
}
const minor=road('a','residential',[-15,0,0,0]);
assert(!minor.slowJ);
const major=road('b','primary',[0,-15,0,0,0,15]);
assert(minor.giveWay && minor.slowJ && !major.slowJ);
graph.dropTile('b');
assert(!minor.giveWay && !minor.slowJ);
road('c','primary',[0,0,0,-15],1);
road('d','residential',[0,0,15,0]);
assert(!minor.slowJ);
console.log('OK: predicted crossings, debris braking, junction priority across tile loads and removals');

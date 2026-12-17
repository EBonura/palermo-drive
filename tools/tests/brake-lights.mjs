import assert from 'node:assert/strict';
import { rearLenses, drawStops } from '../../src/traffic/brake-lights.js';

function locate(points) {
  const position = {
    count:points.length, getX:i=>points[i][0], getY:i=>points[i][1], getZ:i=>points[i][2]
  };
  return rearLenses({attributes:{position, surf:{getX:i=>points[i][3]}}},7);
}
assert.equal(locate([[0,0,0,1]]),null);
assert.equal(locate([[-.04,1,-1,7],[.04,1,-1,7]]).length,1);
const pair=locate([[-.6,.75,-2,7],[.6,.75,-2,7],[0,1.2,-2,7],[1,1,2,7],[1,0,-3,1]]);
const points=[];
const instance=[...Array(16).fill(0),0,0,-1,0,0,1,0,0,1,0,0,0,20,1,10,1];
drawStops({add:(x,y,z)=>points.push([x,y,z])},pair,instance,16);
assert.deepEqual(points,[[17.965,1.75,10.6],[17.965,1.75,9.4]]);

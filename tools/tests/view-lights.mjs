import assert from 'node:assert/strict';
import { viewLights } from '../../src/render/view-lights.js';

const info={render:{frame:0}}, cache=viewLights(info);
let matrices=0, textures=0, points=0, spots=0, maps=0;
const map={
  pointLights:{setValue(){points++;}},
  spotLights:{setValue(){spots++;}},
  spotLightMap:{setValue(){maps++;}},
  directionalShadowMatrix:{setValue(){matrices++;}},
  directionalShadowMap:{setValue(){textures++;}},
};
const program={getUniforms:()=>({map})}, data=[];
function draw(source=data){
  map.pointLights.setValue(null,source);
  map.spotLights.setValue(null,source);
  map.spotLightMap.setValue(null,source);
  map.directionalShadowMatrix.setValue(null,source);
  map.directionalShadowMap.setValue(null,source);
}
cache.reset(true);
cache.install(program);
cache.install(program);
draw();draw();
assert.equal(matrices,1);
draw([]);
draw();
assert.equal(matrices,3);
info.render.frame++;
draw();
cache.reset(true);
draw();
cache.reset(false);
draw();draw();
assert.equal(matrices,7);
assert.equal(textures,8);
assert.equal(points,7);
assert.equal(spots,7);
assert.equal(maps,8);

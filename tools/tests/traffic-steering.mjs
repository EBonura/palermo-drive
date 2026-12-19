import assert from 'node:assert/strict';
import { steerOffset } from '../../src/traffic/lane-schedule.js';

for (const hz of [15,30,60,120]) for (const speed of [1,5,12,22,34]) {
  const dt = 1/hz;
  const v = {desiredOffset:2.3, swerve:0};
  for (const offset of [2.3, 0, -2.3, 2.3]) {
    v.desiredOffset=offset;
    for (let i=0;i<hz*18;i++) {
      const x=v.swerve, before=v.steerSlope || 0;
      steerOffset(v,0,dt);
      assert.equal(v.swerve,x,'No lateral motion at rest');
      const slope=steerOffset(v,speed*dt,dt);
      assert.ok(Math.abs(slope-before)<1.36*dt+.002);
      assert.ok(Math.abs(slope)<=.361);
      assert.ok(Math.abs(v.swerve-x)<=3*dt+.002);
    }
    assert.ok(Math.abs(v.swerve-offset)<.01,JSON.stringify({hz,speed,v}));
  }
}
console.log('Steering passed at 15–120 Hz and 1–34 m/s');

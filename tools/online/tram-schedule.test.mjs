import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tramSchedule,tramAt} from '../../src/roads/tram-schedule.js';
import {TRAM_PATTERNS} from '../../assets/traffic/tram-lines.js';
test('all tram directions seek exactly, dwell at platforms and reverse at termini',()=>{
  const routes=TRAM_PATTERNS.map(pt=>{
    let L=0;
    for(let i=2;i<pt.path.length;i+=2)L+=Math.hypot(pt.path[i]-pt.path[i-2],pt.path[i+1]-pt.path[i-1]);
    return {...pt,schedule:tramSchedule({...pt,L})};
  });
  for(const a of routes){
    const b=routes.find(p=>p!==a && p.line===a.line);
    const out={}, cycle=a.schedule.period+(b?.schedule.period||0);
    for(const leg of a.schedule.legs){
      tramAt(out,a,b,leg.arrival+1);
      assert.equal(out.s,leg.to);assert.equal(out.v,0);assert.ok(out.dwell>0);
      tramAt(out,a,b,leg.start+cycle*300.0+.5);
      assert.ok(Math.abs(out.s-leg.from-.1125)<.001);
    }
    tramAt(out,a,b,a.schedule.period+.1);
    assert.equal(out.pt,b||a);
    const late={};
    tramAt(late,a,b,1797617858.44);
    tramAt(out,a,b,1797617858.44);
    assert.deepEqual(out,late);
  }
});

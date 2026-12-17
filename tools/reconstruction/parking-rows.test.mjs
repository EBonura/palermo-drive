import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lotRows,lotSurfaces} from '../../src/city/parking-rows.js';

test('surface keys resolve unambiguously to eligible parking polygons',()=>{
  for(const [id,keys] of Object.entries(lotSurfaces)){
    const tile=JSON.parse(readFileSync(new URL('../../world/tiles/'+id+'.json',import.meta.url)));
    for(const [x,z,n] of keys){
      const match=tile.props.areas.filter(a=>a.k==='parking' && a.p[0]===x && a.p[1]===z && a.p.length===n);
      assert.equal(match.length,1,id);
      assert.ok(!['multi-storey','garage_boxes','underground'].includes(match[0].ptype));
      assert.notEqual(match[0].access,'no');
      assert.ok(x!==458.6 || z!==804.3,'Fazello uses a bespoke layout');
    }
  }
});

test('each bay has one owner even across tile edges and no overlapping neighbours',()=>{
  const grid=new Map();
  let total=0;
  for(const [key,rows] of Object.entries(lotRows)){
    for(const [ox,oz,angle,n,flags] of rows){
      const c=Math.cos(angle),s=Math.sin(angle),w=flags&1?5.5:2.55,d=flags&1?2.3:5.1;
      assert.ok(n>0 && Number.isInteger(n));
      for(let i=0;i<n;i++){
        const x=ox+i*w*c,z=oz+i*w*s;
        assert.equal(Math.floor(x/500)+'_'+Math.floor(z/500),key);
        const a={x,z,c,s,w,d};
        const separated=(p,q)=>{
          const u=Math.abs(p.c*q.c+p.s*q.s), v=Math.abs(p.s*q.c-p.c*q.s);
          const dx=q.x-p.x,dz=q.z-p.z;
          // Positions are quantized to a centimetre when the rows are packed.
          return 2*Math.abs(dx*p.c+dz*p.s)>=p.w+q.w*u+q.d*v-.04 ||
            2*Math.abs(dx*p.s-dz*p.c)>=p.d+q.d*u+q.w*v-.04;
        };
        const gx=Math.floor(x/7),gz=Math.floor(z/7);
        for(let j=gx-1;j<=gx+1;j++)for(let k=gz-1;k<=gz+1;k++){
          for(const b of grid.get(j+','+k)||[])assert.ok(separated(a,b)||separated(b,a),key+' at '+x+','+z);
        }
        const cell=gx+','+gz;
        if(!grid.has(cell))grid.set(cell,[]);
        grid.get(cell).push(a);
        total++;
      }
    }
  }
  assert.ok(total>18000);
});

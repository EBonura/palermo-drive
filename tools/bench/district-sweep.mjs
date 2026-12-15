// node tools/bench/district-sweep.mjs BUILD OUT [count] [offset]
// Set PD_SURVEY_IDS to a comma-separated tile list to review specific gaps.
// Set PD_SURVEY_STATIC=1 for stationary views on tiles without a drive.
// Resumable street captures. One browser at a time, released between batches.
// Keep each output tied to its original bundle so reruns cannot mix revisions.
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync,readdirSync,statfsSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const [build,out]=process.argv.slice(2,4).map(x=>resolve(x));
const n=Number(process.argv[4]||24), offset=Number(process.argv[5]||0);
assert.ok(Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(offset)&&offset>=0);
const stationary=process.env.PD_SURVEY_STATIC==='1';
const ids=process.env.PD_SURVEY_IDS
  ? process.env.PD_SURVEY_IDS.split(',').map(x=>x.trim())
  : execFileSync(process.execPath,['tools/perf/district-index.mjs',stationary?'--static':'--sample',String(n+offset)],{encoding:'utf8'}).trim().split(',').slice(offset,n+offset);
assert.equal(new Set(ids).size,ids.length);
assert.ok(ids.length && ids.every(x=>/^-?\d+_-?\d+$/.test(x)));
const bundle=readdirSync(join(build,'js')).find(x=>/^app\..+\.js$/.test(x));
assert.ok(bundle);
mkdirSync(out,{recursive:true});
const plan=JSON.stringify({bundle,ids,stationary:stationary||undefined});
const file=x=>join(out,x);
if(existsSync(file('plan.json')))assert.equal(readFileSync(file('plan.json'),'utf8'),plan);
else writeFileSync(file('plan.json'),plan);
const complete=new Map();
const failed=[];
const save=()=>{
  const shots=ids.map(id=>complete.get(id)).filter(Boolean);
  writeFileSync(file('progress.tmp'),JSON.stringify({bundle,total:ids.length,shots,failed},null,1));
  renameSync(file('progress.tmp'),file('progress.json'));
};
function recover(batch){
  const index=join(batch,'shots.json');
  if(!existsSync(index))return;
  for(const shot of JSON.parse(readFileSync(index))){
    assert.equal(!!shot.status.stationary,stationary);
    if(shot.bundle)assert.equal(shot.bundle,bundle);
    assert.ok(ids.includes(shot.id)&&shot.file===shot.id+'-'+shot.hour+'.jpg');
    if(!existsSync(join(batch,shot.file))||statSync(join(batch,shot.file)).size<100)continue;
    const {x,z,dist,backs}=shot.status;
    const actual=Math.floor(x/500)+'_'+Math.floor(z/500);
    complete.set(shot.id,{...shot,file:batch.slice(out.length+1)+'/'+shot.file,actual,
      review:actual!==shot.id||shot.status.routeOffset>5||(!stationary&&dist<15)||!!backs||shot.status.insideParked.some(p=>p.depth>.35)});
  }
}
for(const b of readdirSync(out))if(/^run-\d+$/.test(b))recover(file(b));
save();
let seq=Date.now();
for(let i=0;i<ids.length;i+=6){
  const {bsize,bavail}=statfsSync(out);
  if(bsize*bavail<3e9)throw Error('Low free space, stopped before next batch');
  const todo=ids.slice(i,i+6).filter(id=>!complete.has(id));
  while(todo.length){
    const folder=file('run-'+seq++);
    const r=spawnSync('tools/release/withbrowser.sh',['node','tools/bench/district-views.mjs',build,folder,todo.join(',')],{stdio:'inherit'});
    if(r.error||r.signal)throw r.error||Error('Interrupted '+r.signal);
    recover(folder);
    while(todo.length&&complete.has(todo[0]))todo.shift();
    if(todo.length)failed.push(todo.shift());
    save();
    console.log(complete.size,'of',ids.length,failed.length,'failed');
    if(failed.length>=3)throw Error('Three captures failed, inspect logs before resuming');
  }
}
if(failed.length)process.exitCode=1;

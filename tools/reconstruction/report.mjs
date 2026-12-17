import {validatePair,compareDrives} from './validation.mjs';
// Build a portable, local QA page. The photos and geometry review list stay outside the game.
import fs from 'node:fs';
import path from 'node:path';
import {facadeBlocks} from '../../src/buildings/facade-blocks.js';
const [source,dir,results='data/reconstruction']=process.argv.slice(2);
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const qa=name=>read(path.join(results,name+'.json'));
const geo=qa('geometry');
const refs=read(source);
if(!refs.length||new Set(refs.map(r=>r.id)).size!==refs.length)throw Error('Empty or duplicate views');
const rows=[];
for (const {file,...r} of refs) {
  if(!/^[\w-]+$/.test(r.id) || !/^https:\/\/www\.mapillary\.com\/app\/\?pKey=\d+$/.test(r.url)) throw Error(r.id);
  const shot=side=>path.join(dir,r.id+'-'+side);
  if(!['before','after'].every(k=>fs.existsSync(shot(k)+'.jpg')&&fs.existsSync(shot(k)+'.json'))) throw Error('Missing pair '+r.id);
  const a=read(shot('before')+'.json'),b=read(shot('after')+'.json');
  validatePair(r,a,b);
  fs.copyFileSync(file,path.join(dir,r.id+'.jpg'));
  rows.push({...r,a,b});
}
const tests=[];
if(fs.existsSync(path.join(results,'candidate.json'))){
  const before=qa('staging'),after=qa('candidate');
  tests.push(...compareDrives(before,after));
  if(fs.existsSync(path.join(results,'baseline2.json'))){
    const repeat=qa('baseline2');
    if(repeat.ver!==before.ver)throw Error('Staging version changed');
    compareDrives(before,repeat).forEach(([, ,values],i)=>tests[i].push(values));
  }
}
const cells=Object.entries(facadeBlocks).map(([key,[,pct,rgb]])=>{
 const x=Math.round(+key/256);return [x,+key-x*256,pct,!!rgb];
});
let template=fs.readFileSync(new URL('./report.html',import.meta.url),'utf8');
// A second review can compare local iterations without mislabelling a
// development build as the public staging site.
const localPair=process.argv.includes('--local-pair');
if(localPair){
  template=template.replaceAll('Before · staging','Before · previous local build')
    .replaceAll('Staging view','Previous local build')
    .replaceAll('After · local','After · new local build')
    .replaceAll('Staging →','Previous local →')
    .replaceAll('staging repeat','baseline repeat')
    .replaceAll('unchanged staging build','unchanged baseline')
    .replaceAll('Reveal staging','Reveal previous build');
}
const testNote=fs.existsSync(path.join(results,'test-note.txt'))
  ? fs.readFileSync(path.join(results,'test-note.txt'),'utf8').trim() : '';
const coverage=fs.existsSync(path.join(results,'coverage.json')) ? qa('coverage') : null;
const shops=['before','after'].every(side=>fs.existsSync(path.join(dir,'shops-'+side+'.png')));
const roofs=coverage && fs.existsSync(path.join(dir,'roof0-before.json')) ?
  read(new URL('./roof-views.json',import.meta.url)) : [];
const trains=coverage && fs.existsSync(path.join(dir,'train0-before.json')) ?
  read(new URL('./train-views.json',import.meta.url)) : [];
for(const r of [...roofs,...trains]) {
  const shot=side=>path.join(dir,r.id+'-'+side);
  validatePair(r,read(shot('before')+'.json'),read(shot('after')+'.json'));
}
const clip=fs.existsSync(path.join(dir,'arrival.mp4'));
const json=JSON.stringify({clip,trains,roofs,shops,coverage,rows,cells,geo,tests,testNote,localPair}).replaceAll('<','\\u003c');
fs.writeFileSync(path.join(dir,'index.html'),template.replace('/*DATA*/',()=>json));
console.log(rows.length,'paired views,',tests.length,'drives');

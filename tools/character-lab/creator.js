import {motions} from '../../src/player/character/rig.js'
import {ink as flash} from '../../src/player/character/prints.js'
import * as T from 'three'
import {createLab} from './animation-lab.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {build as classic} from '../../src/player/character/parts-original.js'
import {params,labels,defaults,clean,opts,extras,jackets,tattoos,suits} from '../../src/player/character/garage.js'
const build=(T,q)=>classic(T,params(q))
const $=id=>document.getElementById(id),canvas=document.querySelector('canvas')
const presetList={
 'Sugo':{hair:'balding',old:true,beard:'moustache',top:'sugo',topCol:'white',braces:true,leftArm:'Cala',rightArm:'Rosalia',bottom:'shorts',rightLeg:'star',shoeCol:'brown'},
 'Bomber':{hair:'buzz',glasses:'rect',hat:'cap',hatCol:'red',top:'bomber',bottom:'pants',botCol:'charcoal',earring:true,shoes:'boots',shoeCol:'brown',faceInk:'bolt'},
 'Sciarra':{hair:'long',hairCol:'black',top:'metal',beard:'goatee',leftArm:'skull',rightArm:'tribal',bottom:'shorts',leftLeg:'bolt',shoeCol:'black',shoes:'boots'},
 'Ink':{body:'female',top:'sleeveless',topCol:'black',hair:'bun',hairCol:'red',earring:true,neckInk:'Santuzza',faceInk:'heart',leftArm:'Ficodindia',rightArm:'Rosanero',bottom:'skirt',botCol:'rosanero',leftLeg:'Maiolica',rightLeg:'Rosalia'},
 'Palermo':{hair:'wavy',top:'polo',topCol:'black',botCol:'navy',chain:true,scarf:true,beard:'stubble',hat:'coppola',earring:true},
 'Rocker':{hair:'long',hairCol:'dark_brown',beard:'goatee',top:'long',topCol:'maroon',leather:true,shoes:'boots',shoeCol:'black',chain:true},
 'Tifosa':{body:'female',hair:'curlyl',hairCol:'chestnut',eye:'green',top:'sleeveless',topCol:'rosanero',bottom:'shorts',tattoo:true,earring:true},
 'Vigile':{old:true,hair:'short',hairCol:'gray',hat:'vigile',glasses:'tortoise',top:'longpolo',topCol:'sky',beard:'moustache',shoeCol:'black'}
}
let p
const clips=motions(T)
const lab=createLab(canvas,clips)
const stack=[]
function set(input,push=true){
 const q=clean(input)
 const g=build(T,q),count=g.userData.triangles
 if(p&&push){stack.push(p);if(stack.length>50)stack.shift()}
 p=q;sync()
 lab.setCharacter(g)
 document.querySelector('output').textContent=count+' / 512 triangles'
}

const tabs={Character:['body','old','skin','eye','broad','tall'],Hair:['hair','hairCol','beard'],Headwear:['glasses','hat','hatCol','earring','scar'],Clothes:['top','topCol','bottom','botCol','shoes','shoeCol'],Extras:['braces','chain','scarf','leather'],Ink:['tattoo',...tattoos]}
const controls=[]
function selectField(key,parent){
 const lab=document.createElement('div');lab.className='control';lab.textContent=labels[key];parent.append(lab)
 const group=document.createElement('div');lab.append(group)
 const toggle=key in extras
 const list=toggle?[{id:false,name:['','Off']},{id:true,name:['','On']}]:opts[key]
 const swatches=!!list[0].sw
 group.className=swatches?'swatches':'choices'
 const buttons=list.map(opt=>{
  const b=document.createElement('button');b.type='button';b.dataset.id=opt.id;b.title=opt.name[1];b.setAttribute('aria-label',labels[key]+' · '+b.title)
  if(swatches)b.style.backgroundColor=opt.sw
  else if(tattoos.includes(key)&&opt.id!=='none'){
   const icon=document.createElement('canvas');icon.width=icon.height=88
   flash(icon.getContext('2d'),opt.id,44,44,68)
   b.className='flash';b.append(icon,b.title)
  }else b.textContent=b.title
  b.onclick=()=>set({...p,[key]:opt.id})
  group.append(b);return b
 })
 const detail=document.createElement('span');lab.insertBefore(detail,group)
 lab.dataset.key=key
 controls.push(()=>{
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',p[key]===list[i].id))
  if(swatches)detail.textContent=' · '+list.find(o=>o.id===p[key]).name[1]
  const fixed=key==='topCol'&&['bomber','sugo','metal'].includes(p.top)
  const disabled=fixed||(key==='leather'&&!jackets(p))||(key==='hatCol'&&!['cap','coppola'].includes(p.hat))
  buttons.forEach(b=>b.disabled=disabled)
  if(disabled)detail.textContent=fixed?' · Signature colour':key==='leather'?' · Choose long sleeves first':' · For caps and flat caps'
  else if(key==='leather')detail.textContent=''
  if(key.endsWith('Arm')||key==='tattoo')detail.textContent=jackets(p)||p.top==='bomber'?' · Long sleeves':''
  if(key.endsWith('Leg'))detail.textContent=p.bottom==='pants'?' · Covered by trousers':''
  if(key==='hair')detail.textContent=p.hat==='fazzoletto'?' · Hidden by headscarf':''
 })
}
for(const [name,fields] of Object.entries(tabs)){
 const tab=document.createElement('button'),panel=document.createElement('div')
 tab.textContent=name;panel.id=name;panel.hidden=true
 $('tabs').append(tab);$('options').append(panel)
 if(name==='Ink'){
  const group=document.createElement('div')
  group.innerHTML='<strong>Full sets</strong><span>Both arms, hands, legs, neck and cheek</span>'
  group.id='inkSets'
  const choices=document.createElement('nav')
  for(const [name,setInk] of Object.entries(suits)){
   const b=document.createElement('button')
   b.textContent=name
   b.onclick=()=>set({...p,...setInk})
   controls.push(()=>pressedIfMatch(b,setInk))
   choices.append(b)
  }
  function pressedIfMatch(b,values){
   b.setAttribute('aria-pressed',Object.entries(values).every(([k,v])=>p[k]===v))
  }
  group.append(choices);panel.append(group)
  const picker=document.createElement('nav');picker.id='zones';panel.append(picker)
  for(const k of fields){
   const b=document.createElement('button');b.textContent=k==='tattoo'?'Bands':labels[k];picker.append(b)
   selectField(k,panel)
   b.onclick=()=>{
    for(const button of picker.children)button.setAttribute('aria-pressed',button===b)
    for(const field of panel.querySelectorAll('[data-key]'))field.hidden=field.dataset.key!==k
   }
  }
  picker.children[1].click()
 }else fields.forEach(k=>selectField(k,panel))
 tab.onclick=()=>{
  for(const t of $('tabs').children)t.setAttribute('aria-pressed',t===tab)
  for(const el of $('options').children)el.hidden=el!==panel
 }
}
$('tabs').firstChild.click()
function sync(){
 controls.forEach(f=>f());$('undo').disabled=!stack.length
 $('summary').textContent=['hair','hat','top','bottom'].map(k=>opts[k].find(o=>o.id===p[k]).name[1]).join('  /  ')
}
for(const [name,look] of Object.entries(presetList)){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>set({...defaults,...look});$('toolbar').append(b)
}
$('undo').onclick=()=>{if(stack.length)set(stack.pop(),false)}
function random(all){
 const q={...p}
 for(const key of all?Object.keys(labels):[...tabs.Clothes,...tabs.Extras,'hat','hatCol','glasses']){
  q[key]=key in extras?Math.random()<.28:opts[key][Math.floor(Math.random()*opts[key].length)].id
 }
 set(q)
}
$('random').onclick=()=>random(true);$('outfit').onclick=()=>random(false)
const storageKey='pd.lab.original.garage1'
$('save').onclick=()=>{localStorage.setItem(storageKey,JSON.stringify(p));$('msg').textContent='Look saved locally.'}
$('load').onclick=()=>{const q=JSON.parse(localStorage.getItem(storageKey));if(q)set(q);$('msg').textContent=q?'Saved look restored.':'Save a look first.'}
$('download').onclick=()=>{const link=document.createElement('a');link.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(p,null,2));link.download='driver.json';link.click()}
$('import').onchange=async e=>{
 try{
  const data=JSON.parse(await e.target.files[0].text())
  if(data.v!==1||!opts.body.some(o=>o.id===data.body))throw Error()
  set(data);$('msg').textContent='Driver look imported.'
 }catch{$('msg').textContent='Choose a version 1 driver look JSON file.'}
 e.target.value=''
}
$('reset').onclick=()=>set(defaults)
$('glb').onclick=async()=>{try{const data=await new GLTFExporter().parseAsync(build(T,p),{binary:true,animations:clips});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}));a.download='palermo-character.glb';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}catch(e){$('msg').textContent=e.message}}

set({...defaults,...presetList.Sugo})

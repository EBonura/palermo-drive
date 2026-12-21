import catalog from './wardrobe.json' with { type: 'json' }
export const defaults={v:1,body:'male',old:false,skin:'olive',eye:'brown',hair:'short',hairCol:'black',beard:'none',glasses:'none',hat:'none',hatCol:'brown',top:'tshirt',topCol:'tan',bottom:'pants',botCol:'navy',shoes:'shoes',shoeCol:'white',scarf:false,chain:false,earring:false,tattoo:false,leather:false}
export const extras={broad:'Broad build',tall:'Tall build',scar:'Facial scar',tags:'Dog tags',braces:'Bretelle',scarf:'Rosanero scarf',chain:'Gold chain',earring:'Earring',tattoo:'Arm tattoos',leather:'Leather jacket'}
export const labels={body:'Body',old:'Age',skin:'Skin',eye:'Eyes',hair:'Hair',hairCol:'Hair colour',beard:'Facial hair',glasses:'Glasses',hat:'Headwear',hatCol:'Hat colour',top:'Top',topCol:'Top colour',bottom:'Bottoms',botCol:'Bottom colour',shoes:'Footwear',shoeCol:'Shoe colour',...extras,faceInk:'Cheek',neckInk:'Neck',leftArm:'Left arm',rightArm:'Right arm',leftLeg:'Left leg',rightLeg:'Right leg'}
const simple=(id,label)=>({id,name:[label,label]})
export const opts={...catalog.options,body:catalog.bodies.map(x=>simple(x,x==='male'?'Male':'Female')),old:[simple(false,'Young'),simple(true,'Older')]}
opts.top=[...opts.top,simple('sugo','Canottiera al sugo'),simple('bomber','Bomber'),simple('metal','Metal tee')]
export const tattoos=['leftArm','rightArm','leftLeg','rightLeg','neckInk','faceInk']
export const sleeves=['Marina','Blackwork','Mosaico','Giardino']
export const suits=Object.fromEntries([...sleeves,'Clear'].map((name,i)=>{
 const limb=i===4?'none':name
 return [name,{tattoo:false,leftArm:limb,rightArm:limb,leftLeg:limb,rightLeg:limb,
  neckInk:limb,
  faceInk:['star','bolt','star','heart','none'][i]}]
}))
for(const k of tattoos){
 defaults[k]='none'
 opts[k]=['none',...(k==='faceInk'?[]:sleeves),'Cala','Ficodindia','Rosalia','Rosanero','Maiolica','Santuzza','anchor','heart','bolt','star','skull','tribal'].map(id=>simple(id,id[0].toUpperCase()+id.slice(1)))
}
defaults.tall=defaults.scar=defaults.braces=defaults.broad=defaults.tags=false
opts.hair=[...opts.hair,simple('knot','Undercut bun'),simple('waves','Onde lunghe'),simple('fade','Ciuffo sfumato'),simple('sweep','Ciuffo laterale')]
opts.beard=[...opts.beard,simple('point','Pizzo e baffi'),simple('longbeard','Barba lunga'),simple('trim','Barba corta'),
 {id:'handlebar',name:['Baffi a manubrio','Handlebar moustache']},
 {id:'tapered',name:['Barba a punta','Long pointed beard']},
 {id:'taperedHandlebar',name:['Barba e manubrio','Beard and handlebar moustache']}]
opts.glasses=[...opts.glasses,simple('wrap','Mascherina'),simple('optical','Vista'),simple('ruby','Aviator rossi')]
opts.top.push(simple('sigil','Sigillo'),simple('wings','Ali nere'),simple('eclipse','Eclissi'),simple('linen','Camicia risvoltata'),simple('waistcoat','Gilet'))
opts.leftArm.push(simple('sun','Sole'))
opts.rightArm.push(simple('sun','Sole'))
for(const k of ['hatCol','topCol','botCol','shoeCol']) opts[k]=opts.cloth
export const jackets=s=>['long','longpolo'].includes(s.top)
export function clean(input){
 const s={...defaults}
 for(const key of Object.keys(labels)){
  const val=input?.[key]
  if(key in extras)s[key]=val===true
  else if(opts[key].some(o=>o.id===val&&(!o.bodies||o.bodies.includes(input.body))))s[key]=val
 }
 s.leather&&=jackets(s)
 return s
}
// Pick from the same catalogue as the wardrobe, including the 3D-only options.
export function randomDriverLook(rnd=Math.random){
 const pick=list=>list[Math.floor(rnd()*list.length)].id
 const s={body:pick(opts.body),old:rnd()<0.2}
 const chance={beard:s.body==='male'?0.4:0,glasses:0.3,hat:0.3}
 for(const key of Object.keys(labels)){
  if(key in s)continue
  if(key in extras){s[key]=rnd()<0.16;continue}
  const rate=chance[key]??(tattoos.includes(key)?0.12:1)
  s[key]=rnd()<rate?pick(opts[key].filter(o=>!o.bodies||o.bodies.includes(s.body))):'none'
 }
 return clean(s)
}
export function params(s){
 const sw=k=>opts[k].find(o=>o.id===s[k]).sw
 const female=s.body==='female'
 return {game:s,body:s.broad?2:female?3:1,face:s.broad?1:female?0:2,skin:sw('skin'),eye:sw('eye'),
 hair:['none','balding'].includes(s.hair)||s.hat==='fazzoletto'?0:1,hairColor:sw('hairCol'),
 beard:({none:0,stubble:0,moustache:1,goatee:2,full:3,point:2,longbeard:3,trim:3,handlebar:1,tapered:3,taperedHandlebar:3})[s.beard],glasses:0,
 hat:({none:0,coppola:1,straw:4,cap:2,vigile:2,fazzoletto:3})[s.hat],
 top:s.leather?3:['sleeveless','vneck','sugo'].includes(s.top)?5:0,
 bottom:({pants:0,shorts:1,skirt:3})[s.bottom],shoes:s.shoes==='boots'?2:0,
 shirt:({sugo:'#fff9e8',metal:'#1c1921',bomber:'#14161f'})[s.top]||sw('topCol'),pants:sw('botCol'),shoeColor:sw('shoeCol'),
 accent:({vigile:'#f9f3e0',straw:'#eabe71',fazzoletto:'#211d27'})[s.hat]||sw('hatCol')}
}

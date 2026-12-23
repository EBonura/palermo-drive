// Who walks with whom, who owns an umbrella and what someone standing about is
// doing. Every answer comes from the person's permanent identity and the street
// clock, so all the players on a street see the same friends, in the same mood.
import { roll, clearLeg } from './street-walks.js';

// The lattice of the streets, the beaches and the bus passengers leave these two
// bits free: a friend has an identity of their own and it names who they are with.
export const friendId = (id,k) => (id ^ 0x20000000 ^ (k===2 ? 0x2000 : 0)) >>> 0;

const YOUNG='ragazzo ragazzo2 teen teen2 skinny tuta', NIGHT='nightboy nightboy2 nightgirl nightgirl2 nightgirl3 glam1 glam2';
const CIRCLES=[
  [/^nonna/,'nonna nonna2 nonna3 signora'],
  [/^(nonno|coppola)/,'nonno coppola coppola2 nonno_gilet'],
  [/^tourist/,'tourist tourist2'],
  [/^mamma/,'kid kid2 signora'],
  [/^(signora|borsa|shopper)/,'signora signora2 borsa shopper kid kid2'],
  [/^(kid|scuola)/,'kid kid2 scuola'],
  [/^(tifos)/,'tifoso tifoso2 tifosa tifoso_kid'],
  [/^(ragazzo|teen|skinny|tuta|hooded)/,YOUNG],
  [/^(nightboy|nightgirl|glam)/,NIGHT],
  [/^metal/,'metal_long metal_vest metal_bald metal_f metal_f2'],
  [/^suit/,'suit suit2'], [/^suora/,'suora'], [/^priest/,'suora priest'], [/^(carabiniere|vigile)/,'$'],
].map(([who,list])=>[who,list.split(' ')]);
export function circle(variant) {
  const c=CIRCLES.find(([who])=>who.test(variant));
  return c && (c[1][0]==='$' ? [variant] : c[1]);
}
// How many friends someone is out with. More of them after dark.
export function friends(id,variant,night) {
  if(!circle(variant) || roll(id,40)>=(night?.42:.24)) return 0;
  return roll(id,41)<.34 && !/^(carabiniere|vigile|mamma)/.test(variant) ? 2 : 1;
}
// Friends stop for a good while. One place in the walk's own clock.
export const chatPause = id => 14+roll(id,45)*26;
export function repace(path,id,pause) {
  path.pause=pause;
  path.period=2*path.travel+pause;
  path.phase=roll(id,5)*path.period;
}

// The first friend walks at the shoulder, the second a step behind between the
// two, which is also a ring to talk in once they stop. Null without the room.
export function besidePath(lead,k,cell,block) {
  const length=lead.travel*lead.speed, ox=Math.floor(lead.x/block)*block, oz=Math.floor(lead.z/block)*block;
  const kind=cell(lead.x,lead.z);
  for(const side of lead.side ? [lead.side] : [1,-1]) {
    const across=side*(k===2?.42:.84), back=k===2?.78:0;
    const x=lead.x+lead.dz*across-lead.dx*back, z=lead.z-lead.dx*across-lead.dz*back;
    if(x<ox||x>=ox+block||z<oz||z>=oz+block || cell(x,z)!==kind) continue;
    if(clearLeg(x,z,lead.dx,lead.dz,length,cell,ox,oz,block)<length) continue;
    return {...lead,x,z,side,place:k};
  }
  return null;
}

// Where each of them looks once they stop: at the middle of the ring.
export function lookIn(path) {
  const k=path.place|0, across=path.side*(k===2?.42:k?.84:0), back=k===2?.78:0, third=path.party>2 ? .26 : 0;
  const u=path.side*.42-across, w=back-third;
  return Math.atan2(path.dz*u+path.dx*w,-path.dx*u+path.dz*w);
}

// Most grown-ups carry an umbrella. Those without mostly stay in while it pours.
const BARE=/^(kid|scuola|tifoso_kid|jogger|healed|wheelchair|chair|mamma|dogwalker|swim|beach|summer|shaka|motorin|carabiniere|vigile|wanderer|founder|mr_prince)/;
const bare=new Map();   // asked for everybody on screen, every frame it rains
export const ownsUmbrella = (id,variant) => {
  let without=bare.get(variant);
  if(without===undefined) bare.set(variant,without=BARE.test(variant));
  return !without && roll(id,42)<.74;
};
export const staysIn = (id,variant,rain) => rain>.05 && !ownsUmbrella(id,variant) && roll(id,43)<rain*.8;
// 0 shut, 1 open: people put them up one after the other as the shower starts.
export const umbrellaOpen = (id,rain) => Math.max(0,Math.min(1,(rain-.08-.2*roll(id,46))*12));

// What hands are doing while someone stands still. party: how many talk together,
// seat: which of them this is, base: the identity they share.
export function gesture(id,t,{party=0,seat=0,base=id,phone=false}={}) {
  if(party>1) {
    const turn=Math.floor(t/3.6+roll(base,47)*50);
    if(Math.floor(roll(base^turn,48)*party)===seat) return 'talk';
    return roll(id^turn>>2,49)<.4 ? 'cross' : 'idle';
  }
  const spell=roll(id^Math.floor(t/14+roll(id,50)*9),51);
  return phone && spell<.42 ? 'phone' : spell>.8 ? 'cross' : 'idle';
}

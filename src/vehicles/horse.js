import { cyclePanel } from './cycle-panels.js';

// Local origin under the rump. Emit the same anatomy to the single traffic
// batch or to separate moving groups for the trotter. All distances in metres.
export function buildHorse(emit, racing=false) {
  const along=(part,mat,rows,n=8,x=0)=>emit(part,mat,cyclePanel(rows,n,1).translate(x,0,0));
  // Vertical sections read [height, forward, half width, half depth].
  const up=(part,mat,rows,n=6,x=0)=>emit(part,mat,
    cyclePanel(rows.map(([y,z,w,d])=>[y,-z,w,d]),n,1).rotateX(-Math.PI/2).translate(x,0,0));

  along('body','coat',[
    [-.064,1.36,.09,.126],[.035,1.335,.226,.252],[.244,1.307,.298,.343],
    [.482,1.266,.285,.336],[.735,1.22,.274,.33],[1.008,1.226,.309,.384],
    [1.29,1.263,.292,.396],[1.48,1.302,.224,.324],[1.598,1.33,.117,.17]
  ],10);
  up('head','coat',[
    [1.25,1.382,.178,.173],[1.514,1.435,.218,.291],[1.71,1.555,.164,.245],
    [1.93,1.712,.129,.193],[2.08,1.82,.101,.115],[2.157,1.867,.076,.073]
  ],8);
  // Jaw, forehead, bridge, soft muzzle and nostrils.
  along('head','coat',[[1.788,2.04,.083,.106],[1.911,2.018,.137,.179],
    [2.03,1.999,.124,.151],[2.162,1.891,.093,.11],[2.269,1.797,.083,.102]]);
  along('head','muzzle',[[2.222,1.816,.084,.092],[2.31,1.756,.097,.108],[2.382,1.746,.069,.071]]);
  up('head','hair',[[1.546,1.218,.043,.077],[1.668,1.29,.066,.089],
    [1.932,1.517,.062,.095],[2.114,1.756,.052,.12],[2.2,1.875,.03,.066]]);
  up('tail','hair',[[.514,-.29,.037,.026],[.694,-.255,.109,.076],
    [1.033,-.196,.086,.095],[1.363,-.125,.057,.082],[1.486,.01,.066,.067]]);
  for(const s of [-1,1]){
    up('head','coat',[[2.093,1.9,.04,.053],[2.218,1.906,.04,.044],[2.305,1.943,.009,.01]],5,s*.073);
    along('head','hair',[[2.005,2.04,.013,.016],[2.04,2.044,.022,.025],[2.067,2.04,.01,.011]],5,s*.114);
    along('head','hair',[[2.315,1.775,.009,.019],[2.36,1.774,.016,.022]],5,s*.076);
    for(const front of [true,false]){
      const part=(front?'f':'h')+(s>0?'l':'r');
      const z=(front?1.353:.247)+(racing?0:s*(front ? .102 : -.104));
      const x=s*.154, k=z+(front ? .044 : -.102);
      up(part,'coat',[[.107,z,.043,.052],[.21,z-.018,.058,.069],
        [.421,k,.045,.057],[.556,k,.064,.083],[.793,z+(front?-.035:.105),.089,.133],
        [1.035,z,.124,.195],[1.294,z,.12,.179]],6,x);
      up(part,'hoof',[[.003,z+.038,.082,.109],[.076,z+.023,.076,.084],[.138,z,.051,.056]],6,x);
    }
  }
}

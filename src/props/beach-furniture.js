// Mondello and Valdesi. Yellow fabric and blue loungers at the lido,
// pale marine boards and red roofs along the back of the beach.
// https://www.mondelloitalobelga.it/lido-valdesi.html
// https://www.3bmeteo.com/community/fotogallery/mondello-lido-valdesi/134687
import * as THREE from 'three';

const paint=h=>new THREE.Color(h);
const frame=paint('#edece5'), blue=paint('#3689b9'), white=paint('#fffefa');
const roof=paint('#b44933'), trim=paint('#276379'), boards=paint('#98c5cd');

// The pole meets the apex. Two crossed ribbons in the existing double-sided
// mesh fund the folding frames at a lower cost than the original 42 triangles.
export function parasol(m){
  for(const [x,z] of [[.035,0],[0,.035]])
    m.face(frame,[[-x,-.18,-z,.55],[x,-.18,z,.55],[x,2.55,z],[-x,2.55,-z]]);
  const edge=i=>[1.45*Math.cos(i*Math.PI/4+.2),2.05,1.45*Math.sin(i*Math.PI/4+.2),.86];
  for(let i=0;i<8;i++)m.face(white,[edge(i+1),edge(i),[0,2.55,0,1.14]],i%2?.73:1);
}

export function lounger(m){
  m.face(blue,[[-.32,.29,.85],[.32,.29,.85],[.32,.29,-.37,.72],[-.32,.29,-.37,.72]]);
  m.face(blue,[[-.32,.29,-.37,.72],[.32,.29,-.37,.72],[.32,.68,-.84],[-.32,.68,-.84]]);
  for(const x of [-.32,.32]){
    m.face(frame,[[x,.29,-.37],[x,.29,.85],[x,.224,.85,.61],[x,.224,-.37,.61]]);
    for(const k of [1,-1]){
      const z=k*.33+.08, foot=z+k*.24;
      // Project the tapered back feet below grade. The visible portion
      // still has 4 cm of width where it enters the sand.
      if(k<0)m.face(frame,[[x,.224,z-.04],[x,.224,z+.04],[x*.87,-.32,z-.35,.5]]);
      else m.face(frame,[[x,.224,z-.03],[x,.224,z+.03],[x*.91,-.15,foot+.03,.6],[x*.91,-.15,foot-.03,.6]]);
    }
  }
}

export function lidoKiosk(m,detail){
  const face=(c,x0,y0,x1,y1,z,k=1)=>m.face(c,[[x0,y0,z,k],[x1,y0,z,k],[x1,y1,z],[x0,y1,z]]);
  // Solid returns, a service opening in front and a real recess behind it.
  // Extend the skirt below the centre sample on sloping shorelines.
  const courses=[-.48,.12,.54,.96,1.44,1.84,2.41];
  for(let i=1;i<courses.length;i++){
    const y=courses[i-1],h=courses[i],k=.72+.032*i;
    for(const x of [-1.6,1.6])
      m.face(boards,[[x,y,-1.2,k],[x,y,1.2,k],[x,h,1.2],[x,h,-1.2]]);
    face(boards,-1.6,y,1.6,h,-1.2,k);
    if(i<=3)face(boards,-1.6,y,1.6,h,1.2,k);
  }
  for(const x of [-1.6,1.6])m.face(frame,[[x,2.41,-1.2],[x,2.41,1.2],[x,2.69,0]]);
  face(boards,-1.6,1.84,1.6,2.41,1.2,.68);
  for(const k of [-1,1]){
    face(boards,1.14*k,.96,1.6*k,1.84,1.2);
    const x=1.14*k;
    m.face(trim,[[x,.96,.9],[x,.96,1.2],[x,1.84,1.2],[x,1.84,.9]]);
    const z=1.34*k;
    m.face(roof,[[-1.74,2.4,z],[1.74,2.4,z],[1.74,2.7,0],[-1.74,2.7,0]]);
    face(roof,-1.74,2.32,1.74,2.4,z,.65);
    for(const a of [-1.74,1.74])
      m.face(roof,[[a,2.32,z,.7],[a,2.4,z],[a,2.7,0],[a,2.62,0,.7]]);
  }
  face(paint('#20282f'),-1.14,.96,1.14,1.84,.90);
  m.box(-1.24,.89,.897,1.24,.97,1.6,paint('#976f4e'));
  m.box(-1.19,1.8,.89,1.19,1.86,1.28,trim);
  for(let i=0;i<10;i++){
    const x=-1.5+.3*i,c=i%2?trim:white;
    m.face(c,[[x,2.26,1.2],[x+.3,2.26,1.2],[x+.3,2.01,1.9],[x,2.01,1.9]]);
    face(c,x,1.87,x+.3,2.01,1.9,.8);
  }
  if(!detail)return;
  for(const x of [-1.56,1.56])for(const z of [-1.16,1.16])
    m.box(x-.065,-.48,z-.065,x+.065,2.4,z+.065,frame,.5,1,false);
  for(const x of [-1.14,0,1.14])m.box(x-.036,.97,1.155,x+.036,1.8,1.25,trim,.76,1,false);
  m.box(-1.14,1.338,.9,1.14,1.366,1.074,frame,.7,1,false);
  const glass=['#61b397','#c58432','#b03327','#7aaccc'].map(paint);
  for(let j=0;j<2;j++)for(let i=0;i<12;i++){
    if((i+3*j)%7===3)continue;
    const x=(i-5.5)*.18,y=j?1.366:.97,h=y+.21+.06*((i+j)%3)/2;
    m.face(glass[(i+j)%4],[[x-.052,y,1,.6],[x+.052,y,1,.6],[x+.052,h,1],[x+.019,h+.066,1],[x-.019,h+.066,1],[x-.052,h,1]]);
  }
}

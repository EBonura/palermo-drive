import * as THREE from 'three';

// Each cross section is [z, centre height, half width, half height].
// Keep one UV seam underneath and cap both ends. The same meshes work
// on the independent fork, in the player kit and in the traffic bake.
export function cyclePanel(rows, sides=10, power=.68) {
  const p=[],uv=[],index=[];
  const curve=x=>Math.sign(x)*Math.pow(Math.abs(x),power);
  for(let j=0;j<rows.length;j++){
    const [z,y,w,h]=rows[j];
    for(let i=0;i<sides;i++){
      const a=i*2*Math.PI/sides-Math.PI/2;
      p.push(w*curve(Math.cos(a)),y+h*curve(Math.sin(a)),z);
      uv.push(i/sides,j/(rows.length-1));
      const a0=j*sides+i,b=j*sides+(i+1)%sides;
      if(j)index.push(a0-sides,b-sides,b,a0-sides,b,a0);
    }
  }
  const k=(rows.length-1)*sides;
  for(let i=1;i<sides-1;i++) index.push(0,i+1,i,k,k+i,k+i+1);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function saddle(w,h,d) {
  return cyclePanel([[-.5,.08,.31,.26],[-.42,.08,.49,.51],[-.16,.025,.5,.48],
    [.19,-.04,.395,.43],[.435,-.045,.321,.39],[.5,-.05,.214,.22]],10,.55).scale(w,h,d);
}

export function mudguard(r,width,from=-1.14,to=.98) {
  const rows=[];
  for(let i=0;i<=10;i++){
    const t=i/10,a=from+(to-from)*t,rad=r+.035;
    rows.push([rad*Math.sin(a),rad*Math.cos(a),width*(.34+.18*Math.sin(t*Math.PI)),.016+.012*Math.sin(t*Math.PI)]);
  }
  return cyclePanel(rows,8,.72);
}

export function finishCycle(ctx,rig,model) {
  const {mats:m,addMesh,addBox,addTube,addCyl}=ctx;
  const {lean,fork,handlebar,frontWheel,rearWheel}=rig;
  const {id,category,wheelRadius:r,wheelWidth:w,wheelbase}=model;
  const z=wheelbase/2, bike=category==='bicycle', electric=category==='e-scooter';
  const motor=category==='motorcycle', classic=id==='classic-moto';
  const cylinder=(group,x,y,Z,R,h,mat)=>addCyl(group,R,R,h,12,mat,[x,y,Z],[0,0,Math.PI/2]);
  const tube=(a,b,radius,mat)=>addTube(lean,a,b,radius,mat,5);
  const plate=(group,x,y,Z,width,height,mat,angle=0)=>addMesh(group,new THREE.PlaneGeometry(width,height),mat,[x,y,Z],[angle,Math.sign(x)*Math.PI/2,0]);
  if(electric) {
    const width=id==='commuter-e-scooter' ? .21:.15;
    for(let i=-5;i<=5;i++)addBox(lean,width*.78,.005,.009,m.alloy,[0,r+(width>.2 ? .056:.047),i*.045]);
    for(const s of [-1,1]){
      for(const wheel of [frontWheel,rearWheel])cylinder(wheel,s*w*.54,0,0,r*.31,.008,m.chrome);
      plate(lean,s*width*.512,r+.02,-.2,.079,.017,m.taillight);
    }
    addMesh(lean,mudguard(r,w+.022),m.dark,[0,r,-z]);
    addBox(handlebar,.073,.042,.094,m.dark,[0,.013,0]);
    addBox(handlebar,.05,.012,.068,m.display,[0,.038,0]);
    addTube(handlebar,[.194,0,.014],[.255,-.028,.069],.007,m.chrome);
    return;
  }
  if(!bike||id!=='mountain-bike')addMesh(fork,mudguard(r,w+(bike ? .024:.048)),classic?m.chrome:m.frame,[0,r,0]);
  if(bike){
    if(id!=='mountain-bike')addMesh(lean,mudguard(r,w+.024,-1.48,.97),m.dark,[0,r,-z]);
    const bottom=r-.02;
    // Taut upper chain run, lower return through the jockey wheel.
    cylinder(lean,-.061,bottom,-.04,.091,.009,m.dark);
    cylinder(lean,-.071,bottom,-.04,.071,.009,m.alloy);
    cylinder(lean,-.052,r,-z,.059,.024,m.chrome);
    cylinder(lean,-.06,r-.084,-z+.055,.023,.019,m.dark);
    tube([-.069,bottom+.088,-.04],[-.06,r+.056,-z],.006,m.engine);
    tube([-.069,bottom-.088,-.04],[-.06,r-.108,-z+.055],.006,m.dark);
    tube([-.06,r-.108,-z+.055],[-.06,r,-z],.011,m.alloy);
    // A head tube joins the stem, fork crown and swept bars.
    const [,handY,handZ]=model.riderAnchors.leftHand;
    addTube(fork,[0,r+.45,-.2],[0,handY,handZ-z],.017,m.chrome);
    for(const s of [-1,1]){
      if(id!=='mountain-bike') tube([s*.04,r+.006,-z],[s*.07,2*r+.075,-z-.071],.008,m.alloy);
      addTube(handlebar,[s*.158,0,0],[s*.267,-.03,.069],.006,m.chrome);
      for(const wheel of [frontWheel,rearWheel])plate(wheel,s*.009,r*.71,0,.071,.021,m.indicator);
    }
    addTube(fork,[0,r+.286,-.112],[0,r+.393,-.043],.011,m.dark);
    if(id==='mountain-bike') {
      for(const s of [-1,1]) addTube(fork,[s*.05,r,0],[s*.05,r+.218,-.082],.026,m.frame);
    } else {
      addBox(lean,.096,.048,.025,m.taillight,[0,2*r+.085,-z-.207]);
      addCyl(fork,.041,.042,.064,10,m.headlight,[0,r+.39,-.043],[Math.PI/2,0,0]);
    }
    return;
  }
  // Brake rotor faces and dark drilled slots rotate with the axle.
  for(const wheel of [frontWheel,rearWheel]) {
    const x=w*.53;
    cylinder(wheel,x,0,0,r*.412,.008,m.alloy);
    cylinder(wheel,x+.008,0,0,r*.244,.011,m.dark);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      plate(wheel,x+.006,r*.34*Math.cos(a),r*.34*Math.sin(a),.019,.009,m.dark,a);
    }
  }
  for(const s of [-1,1]){
    const hand=model.riderAnchors.leftHand[0];
    addTube(handlebar,[s*(hand-.09),0,.022],[s*(hand+.026),-.016,.076],.007,m.chrome);
    addTube(handlebar,[s*(hand-.103),.012,.021],[s*.078,-.102,0],.006,m.dark);
  }
  if(motor){
    const [,handY,handZ]=model.riderAnchors.leftHand;
    addTube(fork,[0,.77,-.18],[0,handY,handZ-z],.039,m.engine);
    addBox(fork,.166,.06,.131,m.dark,[0,handY-.026,handZ-z]);
    addTube(fork,[0,.835,-.16],[0,.844,-.014],.037,m.dark);
    tube([0,.774,.226],[0,.84,z-.209],.056,m.engine);
    tube([0,.692,.1],[0,.497,.088],.088,m.engine);
    tube([0,.821,.37],[0,.892,z-.161],.054,m.dark);
    if(id==='sport-moto') {
      addMesh(lean,cyclePanel([[-.57,.82,.097,.056],[-.367,.774,.13,.074],[-.172,.728,.119,.092],[-.036,.705,.075,.109]],8),m.dark);
      addMesh(lean,cyclePanel([[-.85,.969,.041,.044],[-.658,.905,.122,.071],[-.46,.84,.137,.054],[-.302,.777,.122,.033]]),m.frame);
      for(const s of [-1,1])for(let i=0;i<3;i++)plate(lean,s*.211,.479+i*.053,.189+i*.042,.179,.028,m.dark,-.34);
    }
    for(const s of [-1,1]){
      cylinder(lean,s*.152,r+.085,.018,.087,.029,m.alloy);
      cylinder(lean,s*.168,r+.085,.018,.062,.014,m.engine);
      tube([s*.075,r+.19,.194],[s*.086,r-.093,.302],.024,m.chrome);
      tube([s*.086,r-.093,.302],[s*.109,r-.113,-.17],.025,m.chrome);
      tube([s*.095,.72,-.096],[s*.081,.837,-.568],.021,m.dark);
      tube([s*.113,.51,-.096],[s*.081,.837,-.568],.015,m.engine);
    }
    addCyl(lean,.056,.056,.024,12,m.chrome,[0,classic?1.001:1.035,.137]);
    if(!classic)for(let j=0;j<5;j++)addBox(lean,.254,.011,.013,m.alloy,[0,r+.193+j*.035,.388-j*.008]);
  } else {
    const delivery=id==='delivery-scooter', sport=id==='sport-scooter';
    // Tie the steering column into the step-through floor.
    tube([0,.268,.202],[0,.275,z-.191],.059,m.engine);
    tube([0,.275,z-.191],[0,.555,z-.128],.062,m.frame);
    const signal=delivery?-z-.3:-model.dimensions[2]/2-.025;
    const [,handY,handZ]=model.riderAnchors.leftHand;
    addTube(fork,[0,.684,-.094],[0,handY,handZ-z],.039,m.engine);
    if(sport){
      addMesh(lean,cyclePanel([[-.347,.77,.112,.195],[-.25,.724,.171,.265],[-.144,.685,.203,.283],[-.048,.653,.164,.199],[.01,.63,.066,.102]]),m.frame,[0,0,z]);
      addMesh(lean,cyclePanel([[-.704,.784,.117,.065],[-.486,.751,.148,.074],[-.266,.68,.156,.078],[.014,.616,.124,.119]]),m.dark);
      addBox(fork,.225,.094,.103,m.dark,[0,handY-.02,handZ-z]);
    } else {
      addMesh(lean,cyclePanel([[-.53,.537,.14,.14],[-.327,.518,.176,.17],[-.167,.493,.135,.202],[-.019,.419,.112,.134],[.066,.33,.102,.041]]),m.frame);
    }
    const height=delivery ? .86:.66;
    addBox(lean,delivery ? .49:.29,.03,.033,m.dark,[0,height,signal+.014]);
    if(!delivery) {
      tube([0,.605,-z],[0,height,signal],.035,m.dark);
      tube([0,.593,-z],[0,r+.145,-model.dimensions[2]/2+.019],.036,m.rubber);
    }
    if(delivery) {
      addMesh(lean,cyclePanel([[-.426,.632,.098,.051],[-.207,.637,.131,.097],[.019,.632,.108,.101],[.116,.599,.061,.044]]),m.dark);
      const end=-model.dimensions[2]/2;
      tube([0,.747,-z],[0,.646,end+.16],.032,m.dark);
      tube([0,.646,end+.16],[0,r+.146,end+.021],.036,m.rubber);
      for(const s of [-1,1])addBox(lean,.046,.307,.024,m.dark,[s*.179,1.031,-z-.256]);
      addBox(lean,.132,.062,.031,m.chrome,[0,1.226,-z-.275]);
    }
    for(const s of [-1,1]){
      tube([s*.109,r,-z],[s*.144,.6,-z+.11],.021,m.alloy);
      tube([s*.118,r,-z],[s*.117,r+.035,-.201],.031,m.engine);
      tube([s*.136,r+.32,z-.125],[s*model.dimensions[0]*.31,r+.32,z-.08],.012,m.chrome);
      if(delivery) {
        plate(lean,s*.264,1.022,-z+.02,.485,.076,m.frame);
        plate(lean,s*.266,.924,-z+.02,.48,.021,m.chrome);
      }
    }
    if(!sport)addBox(lean,.196,.072,.214,m.dark,[0,.675,-.208]);
  }
}

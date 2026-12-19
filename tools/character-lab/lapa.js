// Interactive Lapa 50 study. Follow apeCab in src/player/vehicle-models.js
// in unscaled model metres, with a recessed floor for the jointed driver.
// Only the moving assemblies need their own transforms and draw calls.
export function makeLapa(T) {
  const root = new T.Group(), batches = new Map(), wheels = [], doors = []
  root.name = 'Lapa 50'
  const { PI, sin, cos } = Math, sides = [-1,1]
  const paint='#f86b22', light='#ff9d39', lip='#d74815', shade='#ad321a', cream='#ffe9b4'
  const dark='#192034', grey='#3a4351', tread='#171827', rubber='#28283a', gold='#ffae1b'
  const chrome='#b2c7c8', steel='#8399a0', ink='#0e1122', teal='#0e5866', red='#e62128'
  const solid = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide, flatShading:true })
  const glass = new T.MeshBasicMaterial({color:'#80d5f2',transparent:true,opacity:.15,side:T.DoubleSide,depthWrite:false})
  glass.forceSinglePass = true
  function group(name,x=0,y=0,z=0,parent=root) {
    const g = new T.Group()
    g.name=name; g.position.set(x,y,z);parent.add(g);return g
  }
  function face(g,color,a,b,c,d) {
    if (!batches.has(g)) batches.set(g,{points:[],colors:[]})
    const {points,colors}=batches.get(g), col = new T.Color(color)
    points.push(...a,...b,...c)
    if(d)points.push(...c,...d,...a)
    for(let i=0;i<(d?6:3);i++)colors.push(col.r,col.g,col.b)
  }
  function pane(g,a,b,c,d) {
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3))
    g.add(new T.Mesh(geo,glass))
  }
  function prism(g,color,A,B) {
    face(g,color,...A);face(g,color,...B)
    for(let i=0;i<4;i++) face(g,color,A[i],A[(i+1)%4],B[(i+1)%4],B[i])
  }
  function box(g,color,x,y,z,w,h,l) {
    const ring=d=>[[x-w/2,d,z-l/2],[x+w/2,d,z-l/2],[x+w/2,d,z+l/2],[x-w/2,d,z+l/2]]
    prism(g,color,ring(y-h/2),ring(y+h/2))
  }
  function rod(g,color,a,b,w,n=4) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u = new T.Vector3(0,Math.abs(dir.y)>.95?0:1,Math.abs(dir.y)>.95?1:0).cross(dir).normalize()
    const v = new T.Vector3().crossVectors(dir,u)
    function ring(p,i) {
      const phi=(i+.5)*2*PI/n
      return new T.Vector3(...p).addScaledVector(u,cos(phi)*w).addScaledVector(v,sin(phi)*w).toArray()
    }
    for(let i=0;i<n;i++){
      face(g,color,ring(a,i),ring(a,i+1),ring(b,i+1),ring(b,i))
    }
    for(let i=1;i<n-1;i++){
      face(g,color,ring(a,0),ring(a,i),ring(a,i+1))
      face(g,color,ring(b,0),ring(b,i),ring(b,i+1))
    }
  }
  const trim=group('Cab shell'), front=group('Fork',0,.23,1.15), bar=group('Steering',0,1.16,.60)
  // Tyres and steel hubs as rings in the axle plane. The guard only turns about the steering axis.
  function wheel(parent,x,y,z) {
    const w=group('Wheel',x,y,z,parent)
    wheels.push(w)
    const pos=(i,r,d)=>[d,r*cos(i*PI/6),r*sin(i*PI/6)]
    const rim=(i,r,d,r2,d2,m)=>{
      face(w,m,pos(i,r,d),pos(i+1,r,d),pos(i+1,r2,d2),pos(i,r2,d2))
    }
    for(let i=0;i<12;i++){
      rim(i,.23,-.064,.23,.064,i%2?tread:rubber)
      for(const s of sides){
        rim(i,.23,.064*s,.2,.092*s,rubber)
        rim(i,.2,.092*s,.135,.092*s,tread)
        if(x*s<0){
          face(w,grey,pos(i,.135,.092*s),pos(i+1,.135,.092*s),[.092*s,0,0])
          continue
        }
        rim(i,.135,.092*s,.12,.093*s,chrome)
        rim(i,.12,.093*s,.095,.077*s,i%2?grey:steel)
        rim(i,.095,.077*s,.055,.091*s,chrome)
        rim(i,.055,.091*s,.041,.107*s,steel)
        face(w,grey,pos(i,.041,.107*s),pos(i+1,.041,.107*s),[.107*s,0,0])
      }
    }
    const guard=(i,r,d)=>[x+d,y+r*cos(i*.30),z+r*sin(i*.30)]
    for(let i=-5;i<4;i++){
      face(parent,paint,guard(i,.295,-.116),guard(i,.295,.116),guard(i+1,.295,.116),guard(i+1,.295,-.116))
      for(const s of sides){
        face(parent,lip,guard(i,.295,s*.116),guard(i,.259,s*.119),guard(i+1,.259,s*.119),guard(i+1,.295,s*.116))
      }
    }
  }
  wheel(front,0,0,0)
  for(const s of sides) {
    wheel(root,s*.655,.23,-.76)
    rod(front,grey,[s*.115,0,0],[s*.115,.39,-.09],.027)
    box(root,dark,s*.655,.195,-1.06,.16,.23,.033)
  }
  box(root,ink,0,.27,-.35,.94,.1,2.3)
  box(root,dark,0,.235,-.76,1.25,.091,.13)
  box(root,ink,0,.438,-.76,1.12,.244,.80)
  box(root,grey,0,.35,.41,1.12,.08,1.062)
  const ringStep=(s,z)=>[[s*.576,.312,z],[s*.700,.312,z],[s*.700,.312,z+.035],[s*.576,.312,z+.035]]
  for(const s of sides){
    box(root,lip,s*.59,.276,.43,.245,.04,.89)
    box(root,steel,s*.616,.30,.43,.185,.02,.856)
    for(let i=0;i<6;i++)face(root,dark,...ringStep(s,.162+i*.108))
    box(root,shade,s*.56,.35,.423,.056,.074,1.023)
  }

  // Cargo doors, buffer, gutter, folded sheet ribs and tail lights.
  const bed=group('Van')
  const ring=(y,w,a,b)=>[[-w,y,a],[w,y,a],[w,y,b],[-w,y,b]]
  prism(bed,paint,ring(.55,.692,-1.63,-.177),ring(1.759,.692,-1.63,-.177))
  prism(bed,light,ring(1.759,.692,-1.63,-.177),ring(1.837,.63,-1.565,-.205))
  box(bed,lip,0,.465,-1.38,1.383,.173,.50)
  box(bed,lip,0,.47,-.282,1.38,.16,.209)
  box(bed,dark,0,.407,-1.65,1.386,.106,.092)
  box(bed,chrome,0,.423,-1.69,1.265,.044,.036)
  box(bed,shade,0,1.133,-1.633,.02,1.182,.012)
  box(bed,cream,0,.618,-1.637,.34,.116,.016)
  for(let i=0;i<4;i++)box(bed,paint,0,1.846,-1.375+i*.314,1.088,.018,.08)
  for(const s of sides){
    box(bed,lip,s*.689,1.752,-.90,.034,.027,1.45)
    for(const z of [-1.586,-.218])box(bed,lip,s*.694,1.16,z,.027,1.18,.044)
    for(const [y,h,m] of [[.849,.17,teal],[.96,.037,cream],[.75,.017,cream]]){
      box(bed,m,s*.696,y,-.90,.013,h,1.345)
      box(bed,m,s*.335,y,-1.637,.63,h,.013)
    }
    for(let i=0;i<4;i++)box(bed,lip,s*.698,.615+i*.026,-1.37,.014,.011,.245)
    for(const y of [.659,1.538])box(bed,grey,s*.62,y,-1.645,.118,.048,.03)
    box(bed,chrome,s*.126,1.032,-1.655,.14,.026,.044)
    box(bed,dark,s*.45,.617,-1.648,.18,.095,.041)
    box(bed,red,s*.425,.621,-1.672,.106,.07,.02)
    box(bed,gold,s*.51,.621,-1.672,.052,.07,.02)
  }
  // The seat is lower than the solid sprite tub, with space to fold both knees.
  box(root,ink,0,.563,.166,.43,.35,.433)
  box(root,dark,0,.744,.16,.563,.105,.467)
  box(root,rubber,0,1.06,-.056,.534,.59,.095)
  for(let i=0;i<7;i++){
    box(root,grey,(i-3)*.071,.79,.158,.062,.024,.431)
    box(root,grey,(i-3)*.071,1.072,-.005,.062,.469,.025)
  }
  box(trim,paint,0,1.098,-.138,1.16,1.478,.052)
  box(trim,grey,0,1.499,-.107,.885,.37,.016)
  box(trim,teal,0,1.499,-.097,.853,.338,.012)
  prism(trim,paint,ring(1.846,.606,-.161,.92),ring(1.889,.61,-.165,.932))
  prism(trim,light,ring(1.889,.61,-.165,.932),ring(1.936,.489,-.111,.838))
  box(trim,lip,0,1.854,.923,1.173,.018,.026)

  // Pressed nose and shoulder profile from apePanels, with a single recessed light.
  const nose=(i,v)=>{
    const u=i/8
    return [u*(.5+.012*sin(PI*v)*(1-Math.abs(u))),.52+.5*v+(1-u*u)*(.035-.078*v),
        1.3+(.3+.013*sin(PI*v))*(1-u**4)]
  }
  for(let i=-8;i<8;i++){
    for(const [a,b,k] of [[0,.19,lip],[.19,.78,paint],[.78,1,paint]]){
      face(trim,k,nose(i,a),nose(i+1,a),nose(i+1,b),nose(i,b))
    }
    face(trim,light,nose(i,1),nose(i+1,1),[(i+1)/16,1.022,1.277],[i/16,1.022,1.277])
    face(trim,shade,nose(i,0),nose(i+1,0),[(i+1)/16,.52,1.28],[i/16,.52,1.28])
  }
  box(trim,dark,0,.747,1.604,.372,.192,.042)
  box(trim,chrome,0,.747,1.627,.33,.15,.017)
  box(trim,'#fff4d6',0,.747,1.637,.293,.119,.017)
  box(trim,cream,0,.709,1.648,.281,.018,.007)
  box(trim,teal,0,.90,1.616,.091,.079,.031)
  box(trim,cream,0,.90,1.634,.046,.046,.008)
  box(trim,chrome,0,.578,1.593,.58,.057,.061)
  const upper=[-.477,1.842,.868], lower=[-.494,1.023,1.28]
  const mirror=p=>[-p[0],p[1],p[2]]
  pane(trim,lower,mirror(lower),mirror(upper),upper)
  rod(trim,dark,lower,mirror(lower),.032)
  rod(trim,dark,upper,mirror(upper),.032)
  rod(trim,dark,[.275,1.18,1.225],[-.182,1.095,1.267],.011)
  rod(trim,grey,[-.18,1.052,1.294],[.086,1.144,1.237],.01)
  for(const s of sides){
    rod(trim,chrome,[s*.28,.578,1.594],[s*.435,.556,1.416],.041)
    rod(trim,paint,[s*.49,1.025,1.28],[s*.494,1.859,.876],.049)
    rod(trim,paint,[s*.575,.35,-.108],[s*.576,1.859,-.108],.048)
    rod(trim,paint,[s*.549,.367,.942],[s*.537,1.844,.887],.044)
    const flank=[s*.526,1.034,.946]
    pane(trim,flank,[s*.489,1.038,1.27],[s*.499,1.817,.897],[s*.537,1.817,.892])
    face(trim,paint,[s*.552,.39,.918],[s*.5,.519,1.302],[s*.50,1.021,1.30],flank)
    rod(trim,dark,flank,[s*.477,1.022,1.291],.025)
    rod(trim,dark,[s*.508,1.134,1.167],[s*.732,1.286,1.233],.014)
    box(trim,ink,s*.735,1.348,1.233,.115,.184,.045)
    box(trim,chrome,s*.735,1.348,1.205,.09,.159,.015)
    box(trim,paint,s*.735,1.348,1.255,.097,.149,.019)
    rod(trim,gold,[s*.315,.801,1.57],[s*.407,.801,1.49],.045)
    // Removable panels, with front-edge hinge, interior grab rails and outside pull.
    const pivot=group(s===1?'Left door':'Right door',s*.55,.40,.94)
    doors.push(pivot)
    const door=group('Door panel',-s*.55,-.40,-.94,pivot)
    const at=(z,y,off=0)=>[s*(.55+.05*(.94-z)+off),y,z]
    const panel=(y0,y1,off,color)=>face(door,color,at(-.072,y0,off),at(.884,y0,off),at(.884,y1,off),at(-.072,y1,off))
    panel(.394,1.038,0,paint)
    panel(.401,1.034,-.033,grey)
    panel(.742,.935,.003,teal)
    panel(.75,.767,.005,cream)
    panel(.942,.975,.004,cream)
    for(const y of [.41,1.031,1.807]){
      rod(door,lip,at(-.072,y),at(.891,y),.033)
      rod(door,paint,at(-.072,y+.011,.006),at(.891,y+.011,.006),.029)
    }
    for(const z of [-.068,.874]){
      rod(door,paint,at(z,.402),at(z,1.819),.036)
      rod(door,dark,at(z===-.068?z+.029:z-.029,1.038),at(z===-.068?z+.029:z-.029,1.807),.015)
    }
    // The opening above the quarter light lets the player's face read in profile.
    pane(door,at(-.05,1.053),at(.868,1.053),at(.868,1.35),at(-.05,1.35))
    rod(door,steel,at(-.048,1.348),at(.865,1.348),.008)
    box(door,ink,s*.603,.89,.09,.02,.074,.193)
    box(door,chrome,s*.632,.9,.09,.031,.032,.151)
    rod(door,chrome,[s*.51,.92,.16],[s*.51,.92,.758],.022,6)
    for(const z of [.16,.758])rod(door,dark,[s*.51,.92,z],at(z,.91,-.018),.026)
  }
  // Steering column, handlebar, controls and speedometer.
  box(trim,grey,0,.80,1.178,.97,.413,.219)
  box(trim,dark,0,1,1.14,.952,.071,.283)
  rod(root,steel,[0,.453,.95],[0,1.072,.60],.044,6)
  rod(bar,chrome,[0,-.14,0],[0,.016,0],.026,6)
  rod(bar,chrome,[-.322,0,0],[.322,0,0],.019,6)
  box(bar,dark,0,.011,.036,.19,.101,.124)
  box(bar,steel,0,.027,-.025,.125,.038,.012)
  for(const s of sides){
    rod(bar,dark,[s*.22,0,0],[s*.376,0,0],.03,6)
    rod(bar,ink,[s*.19,-.012,0],[s*.346,-.022,.062],.009)
    box(bar,red,s*.206,.02,0,.025,.018,.025)
  }
  for(const [g,{points,colors}] of batches){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,solid)
    mesh.castShadow=mesh.receiveShadow=true
    g.add(mesh)
  }
  if(typeof document!=='undefined') badges(T,bed)
  const anchors={
    seat:[0,.90,.18],step:[.66,.31,.46],exit:[1.02,0,-.28],
    footL:[.16,.50,.63],footR:[-.16,.50,.63],gripL:[],gripR:[],handle:[],rail:[]
  }
  function rotate(out,cx,cz,x,y,z,a) {
    out[0]=cx+(x-cx)*cos(a)+(z-cz)*sin(a)
    out[1]=y
    out[2]=cz+(z-cz)*cos(a)-(x-cx)*sin(a)
  }
  function update({door=0,otherDoor=0,steer=0,travel=0}={}){
    const open=.42*PI
    doors[1].rotation.y=-door*open
    doors[0].rotation.y=otherDoor*open
    const angle=-Math.max(door,otherDoor)*open
    rotate(anchors.handle,.55,.94,.632,.90,.09,angle)
    rotate(anchors.rail,.55,.94,.51,.92,.45,angle)
    bar.rotation.y=.34*steer
    front.rotation.y=.57*steer
    for(const wheel of wheels)wheel.rotation.x=travel/.23
    rotate(anchors.gripL,0,.60,.30,1.16,.60,bar.rotation.y)
    rotate(anchors.gripR,0,.60,-.30,1.16,.60,bar.rotation.y)
  }
  function cutaway(enabled) {
    trim.visible=!enabled
    for(const door of doors)door.visible=!enabled
  }
  update()
  return {root,anchors,update,cutaway}
}

// Painted sign on the two sides of the freight box and a tiny Palermo plate.
function badges(T,body) {
  function decal(w,h,draw) {
    const image=document.createElement('canvas')
    image.width=w;image.height=h
    draw(image.getContext('2d'))
    const map=new T.CanvasTexture(image)
    map.colorSpace=T.SRGBColorSpace
    return new T.MeshBasicMaterial({map,alphaTest:.38})
  }
  const sign=decal(512,256,g=>{
    g.textAlign='center'
    g.translate(251,143);g.rotate(-.085)
    g.font='italic 900 107px Georgia, serif'
    const w=Math.min(1,430/g.measureText('Palermo').width)
    g.scale(w,1)
    g.lineJoin='round'
    g.lineWidth=10;g.strokeStyle='#143246'
    g.strokeText('Palermo',0,6);g.fillStyle='#143246';g.fillText('Palermo',0,6)
    g.fillStyle='#fff3ca';g.fillText('Palermo',0,0)
    g.font='900 40px sans-serif';g.fillStyle='#153749';g.fillText('D R I V E',0,55)
    for(const s of [-1,1]){
      g.save();g.scale(s,1)
      for(let i=0;i<3;i++)g.fillRect(123,26+i*11,75-i*17,6)
      g.restore()
    }
  })
  const panel=new T.PlaneGeometry(1.224,.61)
  for(const side of [-1,1]){
    const m=new T.Mesh(panel,sign)
    m.position.set(side*.696,1.343,-.90)
    m.rotation.y=side*Math.PI/2
    body.add(m)
  }
  const plate=decal(256,88,g=>{
    g.fillStyle='#0b1d37';g.font='bold 61px monospace'
    g.textAlign='center';g.fillText('PA 800A',128,66,241)
  })
  const m=new T.Mesh(new T.PlaneGeometry(.32,.11),plate)
  m.position.set(0,.62,-1.648);m.rotation.y=Math.PI;body.add(m)
}

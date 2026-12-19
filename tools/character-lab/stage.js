import * as T from 'three'

// A small painted coastline wraps the training floor. The skyline stays far
// behind the actors even when the camera follows a driving vehicle.
function coast(){
 const c=document.createElement('canvas')
 c.width=2048;c.height=768
 const g=c.getContext('2d')
 let seed=42
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const sky=g.createLinearGradient(0,0,0,c.height)
 for(const [n,color] of [[0,'#8579ad'],[.36,'#e79b98'],[.55,'#ffd4a2'],[.69,'#ffd3ae'],[1,'#efd6bd']])sky.addColorStop(n,color)
 g.fillStyle=sky;g.fillRect(0,0,2048,768)
 g.fillStyle='#fff2c4';g.beginPath();g.arc(1495,312,80,0,Math.PI*2);g.fill()
 for(let i=0;i<75;i++){
  g.fillStyle='rgba(255,236,198,'+(.04+rand()*.18)+')'
  g.fillRect(rand()*2048,140+rand()*250,40+rand()*210,rand()*4+1)
 }
 const ridge=(color,points)=>{
  g.fillStyle=color;g.beginPath();g.moveTo(0,520)
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1], [u,v]=points[i]
   for(let j=0;j<12;j++)g.lineTo(x+(u-x)*j/12,y+(v-y)*j/12-rand()*7)
  }
  g.lineTo(2048,520);g.fill()
 }
 ridge('#d59296',[[0,360],[123,290],[280,320],[498,360],[590,376],[760,385],[820,413],[1290,391],[1450,376],[1500,388],[1670,350],[1880,324],[2048,360]])
 ridge('#ad7e92',[[0,408],[75,381],[182,379],[267,330],[315,320],[345,273],[443,269],[466,281],[487,271],[553,278],[593,311],[629,382],[727,399],[845,413],[1360,420],[1675,370],[1860,390],[1930,380],[2048,408]])
 for(let i=0;i<270;i++){
  const x=rand()*2048,y=410+rand()*44
  g.fillStyle=['#bb8992','#cd9791','#d9a494','#af8092'][i%4]
  g.fillRect(x,y,8+rand()*40,500-y)
  if(i%4===0)g.fillRect(x+4,y-7,8,10)
  g.fillStyle='#ffe1a7'
  for(let j=0;j<3;j++)if(rand()>.4)g.fillRect(x+j*6+2,y+4,2,4)
 }
 for(const [x,y,k] of [[114,463,1.2],[236,471,.81],[1730,463,.72],[1840,463,1.18],[1918,456,.7]]){
  g.save();g.translate(x,y);g.scale(k,k);g.fillStyle='#745673'
  g.beginPath();g.moveTo(-6,0);g.lineTo(4,-111);g.lineTo(10,-111);g.lineTo(6,0);g.fill()
  g.translate(6,-111)
  for(let j=0;j<12;j++){
   g.rotate(.524)
   g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(27,-19,48+rand()*11,3);g.quadraticCurveTo(24,-3,0,5);g.fill()
  }g.restore()
 }
 g.fillStyle='#a18d9f';g.fillRect(0,460,2048,310)
 for(let i=0;i<400;i++){
  g.fillStyle=i%2?'#ecb19a':'#fcd3a7';g.fillRect(rand()*2048,460+rand()*52,rand()*60,1)
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 return map
}
export function createStage(scene){
 const sky=coast()
 // Crop to the viewport aspect ratio without stretching the sun.
 scene.background=sky
 const uniforms={focus:{value:new T.Vector2()},water:{value:0},time:{value:0},scroll:{value:new T.Vector2()},angle:{value:0}}
 const floor=new T.Mesh(new T.PlaneGeometry(160,160),new T.ShaderMaterial({
  uniforms,
  vertexShader:`varying vec2 xy;void main(){xy=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
  uniform vec2 scroll,focus;
  uniform float water,time,angle;
  varying vec2 xy;
  float line(float x,float w){float aa=fwidth(x)*.6+.0001;return 1.-smoothstep(w-aa,w+aa,abs(x));}
  void main(){
   float s=sin(angle),c=cos(angle);
   vec2 q=mat2(c,-s,s,c)*xy+scroll;
   vec2 p=fract(q+.5)-.5;
   float gr=max(line(p.x,.004),line(p.y,.004));
   vec3 color=mix(vec3(.135,.119,.175),vec3(.235,.204,.245),smoothstep(0.,5.,length(xy)));
   color+=gr*.06;
   float dash=1.-step(.59,fract(q.y*.33+.22));
   float stripe=line(abs(q.x)-2.4,.039)+dash*line(abs(q.x)-2.56,.035);
   color=mix(color,vec3(.89,.53,.226),.75*stripe);
   if(water>.5){
     float wave=sin(q.y*21.+sin(q.x*7.+time*1.5)+time*2.)+sin(q.y*15.-q.x*4.+time);
     color=mix(vec3(.04,.27,.345),vec3(.20,.67,.66),.45+.33*wave);
     color+=.45*smoothstep(1.72,1.94,wave);
   }
   float d=length(xy-focus);
   color=mix(color,vec3(.72,.39,.38),smoothstep(4.,19.,d));
   gl_FragColor=vec4(color,1.-smoothstep(5.,13.,d));
   #include <colorspace_fragment>
  }`,transparent:true,depthWrite:true
 }))
 floor.rotation.x=-Math.PI/2
 floor.renderOrder=-10
 scene.add(floor)
 const sun=new T.DirectionalLight(0xffedcf,2.15)
 sun.position.set(5,8,4)
 scene.add(new T.HemisphereLight(0xfff8f4,0xe0b6d2,1.82),sun)
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64)
 for(const [n,a] of [[0,.88],[.45,.75],[.75,.34],[1,0]])gradient.addColorStop(n,'rgba(26,12,28,'+a+')')
 g.fillStyle=gradient;g.fillRect(0,0,128,128)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 const shadow=(w,h)=>{
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  m.rotation.x=-Math.PI/2;m.position.y=.006;m.renderOrder=-5
  scene.add(m);return m
 }
 const driver=shadow(1.06,.79),van=shadow(2.4,4.14)
 return {driver,van,uniforms,resize(a){
  sky.repeat.x=Math.min(1,a*660/2048)
  sky.repeat.y=Math.min(.86,2048/(768*a))
  sky.offset.set((1-sky.repeat.x)*.5,Math.max(0,.68-sky.repeat.y*.72))
 }}
}

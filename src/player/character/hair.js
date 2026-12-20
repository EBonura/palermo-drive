// The first two bands are the distant crowd's entire haircut. All locks
// below are attached to the same head bone, using the existing atlas tile.
export function paintHair(rect,shape,oval,cut,colour) {
  const light=colour==='#1c2222'?'#b1caff35':'#ffe29a3d'
  const deep='#160b244f'
  if(cut==='buzz'){
    for(let j=0;j<128;j+=6)for(let i=j%9;i<256;i+=11)rect(i,j,3,3,deep)
    return
  }
  const curly=cut.startsWith('curly')
  if(curly){
    for(let j=27;j<126;j+=43)for(let i=(j%23)-19;i<267;i+=43){
      oval(i,j,22,19,deep);oval(i+3,j-5,20,18,colour)
      oval(i-3,j-9,12,7,light);oval(i+3,j-5,14,8,colour)
    }
  }else{
    // Broken glint across the crown. The join at u=0 is at the nape.
    shape(light,53,54,104,43,98,51,132,48,107,58,110,54,85,62,87,54)
    shape(light,157,53,182,44,175,53,209,47,187,59,190,54,162,61)
    for(let i=0;i<256;i+=38)shape(deep,i,126,i+11,74,i+9,109,i+24,92,i+17,128)
  }
  if(cut==='centre'||cut==='sidepart') {
    const x=cut==='centre'?128:153
    shape(deep,x-3,0,x+3,0,x,58)
  }
}

const lengths={waves:.284,bob:.112,lob:.19,long:.332,centre:.29,curlyl:.264,wavy:.186}
const heights={waves:.05,fade:.038,sweep:.061,buzz:0,quiff:.088,cowlick:.07,curlys:.08,curlyl:.063,wavy:.052,idol:.032,sidepart:.041}

export function sculptHair({cut,hat,skirt,rx,loft,tri}){
  const drop=lengths[cut]||0,volume=heights[cut]??.032
  const tied=cut==='bun'||cut==='pony'||cut==='knot'
  const swept=cut==='sweep'||cut==='sidepart',curl=cut.startsWith('curly')
  const high=cut==='fade'||cut==='knot', cropped=cut==='buzz'
  const wave=cut==='waves'||cut==='wavy', bob=cut==='bob'||cut==='lob'
  const side=rx+.018, width=side+(curl?.049:drop?.024:.009)
  const rings=[
    [1.45,side+.007,.182,0,-.009,1],
    [1.59,width,.192+(curl?.042:.008),0,-.01,.48],
    [1.647+volume*.82,.124,.114,0,-.012,0]
  ]
  if(hat){
    rings[1]=[1.556,side,.18,0,-.009,.48]
    rings[2]=[1.615,.134,.132,0,-.008,0]
    if(tied)rings.splice(1,1)
  }
  const top=loft('hair',hat&&skirt?7:8,rings,(pt,s,c,k)=>{
    const front=c>.2
    if(!k){
      const tilt=swept?s*.034:0
      pt[1]=front?1.561+tilt:1.44-drop
      if(drop&&!front){
        pt[0]*=bob?.99:1.13
        pt[2]-=wave?.018:.032
        pt[1]+=.04*Math.sin(4*s+1.3)+.024*(1+c)
      }
      if(!drop&&!front)pt[1]+=.028*s*s+.022*Math.sin(4*s)
      if(curl)pt[1]+=.028*Math.sin(s*7+1)
      if(high||cropped)pt[1]=1.534+.044*c+(cut==='knot'?.015:0)
      if(front&&cut==='centre')pt[1]+=.035*c
      if(front&&cut==='idol')pt[1]-=.036
      if(front&&hat)pt[1]=1.551
      if(!hat&&front)pt[2]+=.012
    }
    if(hat)return
    if(cropped){
      pt[0]*=.93
      if(k===1)pt[2]*=.91
      return
    }
    if(k===1){
      pt[1]+=(swept?-.023*s:.01*s*c)+(curl?.013*Math.cos(5*s):0)
      if(cut==='quiff'||swept)pt[2]+=.029
      if(drop&&!front)pt[1]-=.048
    }
    if(k===2){
      if(swept){pt[0]-=.027;pt[1]-=.021*s;pt[2]+=.025}
      if(cut==='quiff'){pt[2]+=.046;pt[1]+=.03*c}
      if(cut==='cowlick'){pt[0]-=.03;pt[1]-=.026*s}
      if(curl){pt[0]*=1.18;pt[2]*=1.14;pt[1]+=.018*Math.sin(s*7+1)}
    }
  },false)
  if(!hat){
    // Connect the actual top ring. A low, off-centre peak avoids a flat lid.
    const cap=rings[2]
    const peak=[[cap[3]-(swept?.027:0),cap[0]+(cropped?.006:.031),cap[4]+(cut==='quiff'?.046:0)],.5,.03]
    for(let i=0;i<8;i++)tri('hair',top[i],top[i+1],peak,1.06)
  }
  if(tied){
    const pony=cut==='pony'
    const tail=pony?[[1.155,.031,.038,.029,-.322],[1.385,.084,.087,0,-.252],[1.567,.065,.063,0,-.18]]:
      [[1.487,.041,.047,0,-.191],[1.572,.103,.099,0,-.198],[1.676,.064,.062,0,-.181]]
    if(hat){
      tail.splice(1,1)
      tail[1][0]=1.55
      if(pony)tail[1][2]=.098
    }
    loft('hair',4,tail,null,true)
  }
  if(hat||cropped)return

  // Four faces per tapered lock. The ridge produces a light and a dark
  // plane even on black hair. No alpha test or additional draw calls.
  function lock(root,mid,end,w,angle,depth=.041){
    const c=Math.cos(angle),s=Math.sin(angle)
    const pt=(x,z,u)=>[[mid[0]+x*c+z*s,mid[1],mid[2]-x*s+z*c],u,.43]
    const l=pt(-w,0,.21),r=pt(w,0,.79),ridge=pt(0,depth,.5)
    const a=[root,.5,.09],b=[end,.43,.99]
    tri('hair',l,ridge,a,1.02);tri('hair',ridge,r,a,1.14)
    tri('hair',b,ridge,l,.95);tri('hair',b,r,ridge,.73)
  }
  if(tied){
    if(cut!=='knot')for(const d of [-1,1])
      lock([d*.084,1.641,.075],[d*side*.86,1.553,.103],[d*side,1.377,.103],.034,d*1.12,.019)
    return
  }
  // Overlapping nape locks taper below the shell. The broad shell also
  // carries the silhouette when these facets disappear at the far LOD.
  for(const d of [-1,0,1]){
    const a=Math.PI+d*.91,s=Math.sin(a),c=Math.cos(a)
    const tip=1.398-drop+.038*Math.sin(d*4.8+.75)
    const x=width*s,z=(.192+(curl?.035:0))*c-.016
    lock([x*.49,1.668,z*.54],[x*.89,drop?1.509:1.568,z*.93],
      [x*(bob?.75:.88)+.013,tip,z*(wave?1:.83)],width*.41,a,curl?.046:.045)
  }
  if(curl){
    for(let i=-2;i<=2;i++){
      const a=i*.61,s=Math.sin(a),c=Math.cos(a)
      lock([s*.102,1.709,c*.094],[s*width*.94,1.601+.018*Math.cos(3*i),c*.217],
        [s*side-.015,Math.abs(i)===2?1.445-drop:1.513+.019*Math.sin(4*i),c*.181],.095,a,.048)
    }
    return
  }
  for(const d of [-1,1]){
    const tip=drop?1.433-drop*.88:high?1.475:1.409
    lock([d*.092,1.645,.084],[d*side*.82,1.561,.103],
      [d*(side+(wave?.001:drop?-.017:-.042)),tip,.089],drop?.071:.052,d*1.1)
  }
  if(swept){
    const low=cut==='sweep'?1.51:1.534
    lock([.091,1.686,.084],[.035,1.622,.195],[-.106,low,.175],.098,.08,.042)
    lock([.053,1.674,.089],[-.078,1.59,.167],[-.206,low-.01,.111],.079,-.54)
    lock([.082,1.674,.077],[.121,1.611,.14],[.161,1.518,.107],.047,.5)
  }else if(cut==='quiff'||cut==='fade'){
    const lift=cut==='quiff'?.065:.018
    for(const i of [-1,0,1])lock([i*.08,1.572,.127],[i*.083,1.643,.187-Math.abs(i)*.037],
      [i*.098-.072,1.72+lift-.045*Math.abs(i),.105],.075,i*.61)
  }else if(cut==='centre'||wave||cut==='long'){
    for(const d of [-1,1])lock([0,1.677,.072],[d*.061,1.602,.17],
      [d*.153,1.461+(wave?.015:0),.135],.073,d*.32)
  }else{
    for(const i of [-1,0,1]){
      const dx=i*.097
      const y=bob?1.523:cut==='idol'?1.48+.025*Math.abs(i):1.527+.019*Math.cos(3.7*i+.62)
      if(!i&&cut==='cowlick')lock([0,1.624,.048],[-.038,1.706,.028],[-.139,1.834,.045],.075,.08)
      else lock([dx*.6,1.651,.081],[dx,1.585,.183-.038*Math.abs(i)],
        [dx-(bob?.008:.034),y,.187-.038*Math.abs(i)],.069,i*.55)
    }
  }
}

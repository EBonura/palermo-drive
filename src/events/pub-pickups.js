// Indexed pickups for the pub errand. Match the old lift, scale and dominant
// colours at night. A baked light on the vertices keeps them readable in shade.
// References for the straw binding and crate proportions
// https://catalogo.beniculturali.it/detail/DemoEthnoAnthropologicalHeritage/0900560406
// https://www.mineralpavani.it/it/birre/9-birra-moretti-cl66-x-15-bottiglie-8001435500013.html
import * as THREE from 'three';

const plain=-1;
const white=0xffffff, steel=0xc4d3dc, dark=0x333142, gold=0xf4bc4f, bone=0xfff3d5;

export function itemGeo(shape) {
  const positions=[], colours=[], uv=[], indices=[], c=new THREE.Color();
  function vertex(x,y,z,u,v,tile,hex,k) {
    const id=positions.length/3;
    positions.push(x,y,z);
    c.setHex(hex);
    colours.push(Math.round(255*c.r*k),Math.round(255*c.g*k),Math.round(255*c.b*k));
    if (tile===plain) uv.push(63487, 32768); // solid trim at (124, 32)
    else uv.push(Math.round((tile*60+3+54*u)*65535/128), Math.round((61-58*v)*65535/64));
    return id;
  }
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
  // Continuous spun profile. Each station specifies radius, height and
  // vertical texture coordinate. Only the top cap is visible in a carrier.
  function turn(rows,n,tile=plain,hex=white,x=0,z=0) {
    let from=-1;
    for (const [r,y,v] of rows) {
      const start=positions.length/3;
      for(let j=0;j<=n;j++){
        const a=(j/n-.25)*Math.PI*2;
        vertex(x+Math.sin(a)*r,y,z+Math.cos(a)*r,j/n,v,tile,hex,.74+.24*Math.cos(a+.64));
        if(j&&from>=0)quad(from+j-1,from+j,start+j,start+j-1);
      }
      from=start;
    }
  }
  function lid(r,y,n,hex,tile=plain,x=0,z=0,bottom=false) {
    const first=positions.length/3;
    for(let i=0;i<n;i++){
      const a=(i/n-.25)*Math.PI*2, s=Math.sin(a), t=Math.cos(a);
      vertex(x+r*s,y,z+r*t,.5+.5*s,.5+.5*t,tile,hex,bottom ? .52:1);
      if(i>=2)indices.push(first,first+i-(bottom?0:1),first+i-(bottom?1:0));
    }
  }
  function box(w,d,y0,y1,hex,tile=plain,top=hex,x=0,z=0){
    const a=w/2,b=d/2;
    const rim=[[a,b],[-a,b],[-a,-b],[a,-b]];
    for(let j=0;j<4;j++){
      const [r,t]=rim[j],[l,h]=rim[(j+1)%4],k=[1,.8,.75,.61][j];
      quad(vertex(x+l,y0,z+h,0,1,tile,hex,k),vertex(x+r,y0,z+t,1,1,tile,hex,k),
        vertex(x+r,y1,z+t,1,0,tile,hex,k),vertex(x+l,y1,z+h,0,0,tile,hex,k));
    }
    for(const down of [true,false]){
      const base=positions.length/3;
      for(const [r,t] of rim)vertex(x+r,down?y0:y1,z+t,.5,.5,plain,top,down ? .55:1);
      if(down)quad(base,base+1,base+2,base+3);else quad(base+3,base+2,base+1,base);
    }
  }

  if(['crate','beer','pcrate','bottle'].includes(shape)){
    const pack=shape==='beer', three=shape==='bottle';
    const w=pack ? .51:three ? .6:.64,d=pack ? .35:three ? .3:.46,y=pack ? .22:three ? .25:.34;
    const rim=pack?gold:three?0xbf8958:shape==='pcrate'?0xc62032:0xa92619;
    box(w,d,0,y-.03,white,0);
    box(w+.022,d+.022,y-.03,y,rim,plain,0x33201c);
    if(pack){
      box(.38,.022,.22,.46,0x241f28);
      for (const x of [-.17,.17]) box(.04,.022,.46,.63,0x241f28,plain,dark,x);
      box(.38,.03,.625,.666,gold);
    }
    for(let i=-1;i<=1;i++)for(const j of three?[0]:[-1,1]){
      const x=i*w*.31,z=j*d*.23,r=three ? .074:.063,h=pack ? .418:three ? .49:.433;
      turn([[r,y,1],[r,y+h*.49,.34],[r*.4,y+h*.71,.24],[r*.39,y+h*.93,.09],[r*.49,y+h,.01]],6,1,white,x,z);
      lid(r*.49,y+h,6,gold,plain,x,z);
    }
  } else if(shape==='shaker'){
    turn([[.118,0,1],[.133,.035,.92],[.184,.415,.25],[.194,.437,.18],[.185,.466,.165],
      [.1,.548,.1],[.088,.558,.085],[.094,.633,.01],[.08,.65,0]],12,0);
    lid(.08,.65,12,steel);lid(.118,0,12,dark,plain,0,0,true);
  } else if(shape==='flask'){
    turn([[.216,0,1],[.273,.052,.85],[.316,.219,.36],[.295,.35,.07],[.268,.372,0]],14,0);
    turn([[.268,.372,1],[.234,.495,.58],[.115,.62,.28],[.061,.678,.23],[.059,.889,.12],[.076,.905,.08],[.076,.95,0]],14,1);
    lid(.076,.95,14,gold);lid(.216,0,14,dark,plain,0,0,true);
  } else if(shape==='keg'){
    turn([[.266,0,1],[.28,.037,.95],[.268,.091,.875],[.291,.112,.83],[.269,.141,.777],
      [.269,.461,.27],[.29,.49,.21],[.266,.515,.19],[.288,.628,0]],16,0);
    turn([[.288,.628,0],[.259,.628,0],[.255,.574,1]],16,plain,steel);
    lid(.255,.574,16,0x929fad);lid(.266,0,16,dark,plain,0,0,true);
    turn([[.088,.574,1],[.07,.646,0]],10,plain,dark);lid(.07,.646,10,steel);
  } else if(shape==='barrel'){
    turn([[.305,0,1],[.323,.091,.855],[.357,.34,.5],[.335,.56,.21],[.325,.686,0]],16,0);
    turn([[.363,.686,1],[.363,.74,0]],16,plain,0x9b6035);
    lid(.363,.74,16,white,1);lid(.305,0,16,dark,plain,0,0,true);
  } else if(shape==='mug'){
    turn([[.158,0,1],[.174,.041,.91],[.165,.349,.17],[.175,.414,0]],12,0);
    turn([[.175,.414,1],[.184,.457,.56],[.158,.49,0]],12,plain,bone);
    lid(.158,.49,12,bone);lid(.158,0,12,steel,plain,0,0,true);
    // A flat-sided glass handle, open through the middle.
    for(let j=0;j<=6;j++){
      const a=j*Math.PI/6,t=positions.length/3;
      for(const [r,z] of [[.13,.027],[.086,.027],[.086,-.027],[.13,-.027]]){
        vertex(.152+Math.sin(a)*r,.22-Math.cos(a)*r,z,.5,.5,plain,steel,z>0?1:.69);
      }
      if(j>0)for(let k=0;k<4;k++){const i=t+k,h=t+((k+1)%4);quad(i-4,i,h,h-4);}
    }
  } else if(shape==='vinyl'){
    box(.66,.03,.07,.73,white,0,dark,-.075);
    const n=24, edge=positions.length/3;
    for(const s of [1,-1]){
      const start=positions.length/3;
      for(let j=0;j<n;j++){
        const a=j/n*2*Math.PI*s,x=Math.cos(a),y=Math.sin(a);
        vertex(.155+.31*x,.46+.31*y,.031+s*.013,.5+.5*x,.5-.5*y,1,white,1);
        if(j>=2)indices.push(start,start+j-1,start+j);
      }
    }
    for(let j=0;j<n;j++){
      const b=(j+1)%n;
      quad(edge+j,edge+n+(n-j)%n,edge+n+(n-b)%n,edge+b);
    }
  } else if(shape==='guitar'){
    // Trace a double cutaway, then join the faces with the dark binding.
    const outline=[[-.04,.59],[-.13,.68],[-.17,.58],[-.114,.43],[-.132,.39],[-.197,.301],[-.206,.18],[-.134,.087],[-.055,.054],[.079,.054],[.18,.126],[.208,.226],[.168,.33],[.115,.4],[.111,.46],[.142,.53],[.106,.588],[.074,.534],[.04,.527]];
    const triangles=THREE.ShapeUtils.triangulateShape(outline.map(p=>new THREE.Vector2(...p)),[]);
    const n=outline.length;
    for(const s of [1,-1]){
      const start=positions.length/3;
      for(const [x,y] of outline)vertex(x,y,s*.04,.5+x/.43,(.68-y)/.64,s>0?0:plain,s>0?white:0xa21a24,1);
      for(const [a,b,c] of triangles)indices.push(start+a,start+(s>0?b:c),start+(s>0?c:b));
    }
    for(let i=0;i<n;i++){const j=(i+1)%n;quad(i,n+i,n+j,j);}
    box(.072,.052,.51,1.211,white,1,0x5f3823,0,.021);
    // Keep the fretboard legible even when the strings are sub-pixel.
    for(const y of [.66,.79,.96,1.12]){
      const i=positions.length/3;
      for(const [x,h] of [[-.036,0],[.036,0],[.036,.01],[-.036,.01]])vertex(x,y+h,.048,.5,.5,plain,bone,1);
      quad(i,i+1,i+2,i+3);
    }
    box(.102,.058,1.18,1.33,dark);
    for(const y of [1.204,1.249,1.294])box(.144,.022,y,y+.022,steel);
  } else throw Error('Unknown pub pickup '+shape);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Uint8BufferAttribute(colours,3,true));
  g.setAttribute('uv',new THREE.Uint16BufferAttribute(uv,2,true));
  g.setIndex(indices);
  g.translate(0,.62,0);
  const k=shape==='vinyl'?2.1:shape==='guitar'?1.2:1.5;
  return g.scale(k,k,k);
}

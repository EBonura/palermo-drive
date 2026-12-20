// Each portrait gets one private sheet. Direction is screen space.
// gaze, lid opening, inner / outer brow, mouth, iris scale, asymmetry
const poses = {
  rest:   [ 0,  10,41,43,'soft'],
  left:   [-5,  10,42,43,'soft'],
  right:  [ 5,  10,42,43,'soft'],
  half:   [ 0,   4,45,41,'soft'],
  shut:   [ 0,   0,45,42,'soft'],
  doubt:  [-4,   7,45,42,'crooked',1,8],
  notice: [ 4,  12,40,44,'round',.8,3],
  shock:  [ 0,  14,39,44,'gasp',.64],
  wince:  [ 0,  -1,50,41,'teeth'],
  glare:  [ 0,   7,56,37,'down',.87],
  yell:   [ 0,   9,55,36,'shout',.83],
  teeth:  [ 0,   7,56,39,'teeth',.84],
  smug:   [ 4,   7,45,40,'crooked',1,5],
  grin:   [ 0,  10,40,44,'grin'],
  laugh:  [ 0,  -2,42,46,'laugh'],
  woozy:  [ 2,   5,41,45,'round',1,6],
};
export const frames=Object.keys(poses);
const white='#fff8dc', line='#261727', lip='#521d22', rose='#ef6970';
function expression(p,key){
  const [look,lid,inner,outer,mouth,scale=1,asym=0]=poses[key];
  const brow=['white','gray','blonde','platinum'].includes(p.game.hairCol)?'#755048':p.hairColor;
  return {
    mouth(f,o){
      switch(mouth){
        case 'soft': f(lip,116,96,128,98,141,95,136,100,124,101,118,99);break;
        case 'crooked': f(lip,112,98,126,98,138,94,145,89,142,98,132,102,122,101);f(white,124,99,142,94,137,98,130,100);break;
        case 'round': o(128,100,5,5,lip);o(128,102,3,1.5,rose);break;
        case 'gasp': o(128,101,9,11,lip);o(128,106,5.7,3.7,rose);f(white,122,94,128,91,134,94,132,96,124,96);break;
        case 'down': f(lip,113,104,121,96,134,95,144,102,133,99,122,100);break;
        case 'teeth': f(lip,110,105,115,95,124,92,140,95,146,105,136,103,120,104);
          f(white,113,102,117,96,124,95,139,97,143,102,135,101,125,102);
          f('#a64b45',115,99,126,98,118,100);break;
        case 'shout': f(lip,108,107,113,97,121,91,135,91,143,96,148,110,138,108,118,109);
          f(white,114,98,121,92,135,92,141,97,132,96,122,97);o(128,105,10,3,rose);break;
        case 'grin':
        case 'laugh':f(lip,105,90,120,94,135,94,151,89,143,103,134,110,122,110,113,104);
          f(white,109,93,123,96,137,96,147,92,141,100,126,102,115,99);
          if(mouth==='laugh')o(128,106,8,3.5,rose);
          else f(white,116,100,141,100,134,107,123,107);
      }
    },
    eye(g,r,f,o,sign){
      const side=sign*asym, high=inner-side, end=outer-side;
      const open=lid+side*.32;
      if(lid>0){
        const top=62-open, bottom=62+open*.94;
        const mad=inner>=50;
        const tilt=mad?5:1;
        o(16,64,14,open+1,'#63221a40');
        g.save();
        f(white,4,top+tilt+3,12,top+tilt,23,top-1,29,top+3,28,bottom-5,22,bottom,10,bottom-1,5,bottom-5);
        g.clip();
        const x=15+sign*look,y=key==='woozy'?60+sign*3:62;
        o(x,y,7.6*scale,10.7*scale,line);o(x,y+.8,6.4*scale,9*scale,p.eye);
        o(x,y-.6,4.2*scale,7*scale,line);
        o(x-2*sign,y-3.4,1.9*scale,2.6*scale,white);
        g.restore();
        if(mad||asym)f(line,3,top+tilt+4,9,top+tilt-2,22,top-3,31,top-6,28,top+6,21,top+1,12,top+tilt+2);
        else f(line,3,top+8,6,top+2,12,top-1,23,top-2,29,top+2,31,top+7,23,top+2,12,top+2,7,top+5);
        f('#582621',21,bottom,29,bottom-6,26,bottom);
      }else if(lid===-1)f(line,4,64,28,53,23,59,15,63,28,67,29,71);
      else if(lid===-2)f(line,3,65,10,56,17,54,25,57,30,65,20,60,12,61);
      else f(line,3,62,12,64,20,64,30,59,27,65,18,69,9,67);
      if(lid===14||lid===-2||key==='grin')f(brow,4,high+4,10,high-1,20,high,28,end+2,18,high+4,10,high+4,5,high+7);
      else f(brow,3,high,17,(high+end)/2-5,29,end-1,30,end+2,19,(high+end)/2+1,5,high+6);
    }
  };
}

// Front two segments of the eight-sided head. Keep a gutter for mipmaps.
// The only per-change GPU updates are 5 rows × 12 vertices × 2 floats.
export function portrait(mesh,p,paintHead,headStart){
  const tex=mesh.material.map, source=tex.image, sheet=document.createElement('canvas');
  sheet.width=512;sheet.height=1024;
  const ctx=sheet.getContext('2d');
  ctx.drawImage(source,0,0);
  frames.forEach((key,i)=>{
    paintHead(expression(p,key));
    ctx.drawImage(source,188,0,136,128,128*(i%4),512+128*(i>>2),128,128);
  });
  tex.image=sheet;
  const uv=mesh.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,.5+uv.getY(i)*.5);
  const rest=uv.array.slice(headStart*2,(headStart+5*48)*2);
  let active;
  function face(key){
    if(active===key)return;
    const index=frames.indexOf(key);
    if(index<0&&key!=='original')throw Error('Missing face '+key);
    active=key;
    for(let row=0;row<5;row++){
      const start=row*48+18;
      for(let i=start;i<start+12;i++){
        const u=rest[i*2],v=rest[i*2+1];
        if(index<0)uv.setXY(headStart+i,u,v);
        else uv.setXY(headStart+i,((index%4)+(u*512-188)/136)/4,v-.5-(index>>2)/8);
      }
    }
    uv.clearUpdateRanges();
    for(let row=0;row<5;row++)uv.addUpdateRange((headStart+row*48+18)*2,24);
    uv.needsUpdate=true;
  }
  mesh.userData.face=face;
  face('rest');
}

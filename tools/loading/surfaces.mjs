// Material ID and dominant projection share the previously unused colour byte.
// Coordinates are in the unit sphere, so all 30 models reuse the same sheet.
const finishes = {
  calia:2, pollanca:3, rollo:1, pizzetta:1, sfinciuni:4, barchetta:1,
  stigghiuala:5,mangiaebevi:5,panino:1,accarne:2,abburru:2,babbaluci:6,
  mieusa:1,pastafuinnu:4,triplo:1,ascarettu:7,iris:2,brioscia:1,
  cannualu:8,setteveli:9,azzusa:10,autista:11,cafe:12,forst:10,
  vinu:10,zibibbu:10,ceres:10,cicchetto:10,accendino:13,arancia:14,
};
export function surface(key,p,c,i) {
  const x=p[i+3]-p[i],y=p[i+4]-p[i+1],z=p[i+5]-p[i+2];
  const u=p[i+6]-p[i],v=p[i+7]-p[i+1],w=p[i+8]-p[i+2];
  const nx=Math.abs(y*w-z*v),ny=Math.abs(z*u-x*w),nz=Math.abs(x*v-y*u);
  const axis=ny>=nx && ny>=nz ? 1 : nx>nz ? 2 : 0;
  let t=finishes[key]??0;
  const r=c[i],g=c[i+1],b=c[i+2];
  if(key==='calia' && p[i+1]<0) t=0;
  if(key==='stigghiuala' && p[i+1]<-.24) t=0;
  if(key==='brioscia' && (b>r*.22 || g>r)) t=7;
  if(t===1 && r>g*4) t=4;
  if(key==='mieusa' && r<.25) t=5;
  if(key==='sfinciuni' && g>r*.33) t=1;
  if(t===12 && b>r*.35) t=0;
  if(t===11 && b>r*.62) t=7;
  if(t===10 && r>0.35 && g>r*.6 && b>r*.55) t=0;
  if(t!==7 && t!==10 && t!==13 && b>r*.60 && g>r*.72) t=0;
  return t*3+axis;
}

export async function bakeSurfaces(sharp) {
  let seed=932;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  // Paint directly at final resolution. Large forms use 64 design units,
  // fine pores and hard edges are sampled at quarter-unit spacing.
  const scale=4, size=64*scale, width=size*4;
  const pixels=Buffer.alloc(width*width*3,160);
  for(let t=1;t<=14;t++){
    const col=t%4*size,row=Math.floor(t/4)*size;
    function dab(cx,cy,rx,ry,strength,tint=0){
      cx*=scale;cy*=scale;rx*=scale;ry*=scale;
      for(let y=Math.max(0,Math.floor(cy-ry));y<=Math.min(size-1,cy+ry);y++)
        for(let x=Math.max(0,Math.floor(cx-rx));x<=Math.min(size-1,cx+rx);x++){
          const f=1-((x-cx)/rx)**2-((y-cy)/ry)**2;
          if(f<=0)continue;
          for(let k=0;k<3;k++){
            const j=((row+y)*width+col+x)*3+k;
            pixels[j]=Math.min(250,Math.max(32,pixels[j]+Math.min(1,2.7*f)*(strength+(1-k)*tint)));
          }
        }
    }
    function dots(count,r,d,aspect=1,tint=0){
      for(let j=0;j<count;j++){
        const s=(.45+rand()*.85)*r;
        dab(rand()*64,rand()*64,s,s*aspect,d*(.6+.4*rand()),tint);
      }
    }
    switch(t){
      case 1: // egg wash, toasted bubbles and pores
        dots(46,3,-39,1,19);dots(150,1.5,-92);dots(170,1,55);break;
      case 2: // fried breadcrumbs
        dots(520,.92,-110,1,15);dots(670,.82,95);break;
      case 3: // the cob has individual kernels
        dots(420,.48,61);break;
      case 4: // oily tomato, oven-darkened edges and oregano
        dots(110,3,-85,1,25);dots(90,1.6,89);dots(58,1,-125,2,-38);break;
      case 5: // grill marks softened by rendered fat
        dots(95,3,-99);dots(170,1.5,55);
        for(let x=0;x<68;x+=7)for(let y=0;y<64;y+=2)dab(x-y*.13,y,1.4,2.4,-rand()*110);
        break;
      case 6: dots(130,1.65,-78,1,-56);dots(160,1,68);break; // chopped parsley
      case 7: dots(420,1.2,76);dots(120,1.2,-37);break; // ice
      case 8: dots(210,1.22,-108);dots(350,1.3,102);break; // blistered cannolo shell
      case 9: dab(25,38,35,3,76);dots(160,1,-48);break; // chocolate glaze
      case 10: // glass with paired reflection strips and condensation
        dab(27,32,1.25,53,73);dab(35,32,3,49,-48);dab(39,32,1,42,52);
        for(let i=0;i<120;i++){const x=rand()*64,y=rand()*64;dab(x,y,1,1.4,-65);dab(x,y+.6,.85,.8,130);}break;
      case 11: dots(220,1.35,92);dots(60,1,-50);break;
      case 12: dots(110,2.4,93,1,24);dots(110,1,-65);break; // crema
      case 13: for(let x=0;x<64;x+=3)dab(x,32,.8,64,-24);dab(24,32,2,40,60);break;
      case 14: dots(700,.72,-57);dots(600,.54,69);break; // citrus peel
    }
    if([1,2,4,5,8,14].includes(t)){
      const dense=t===2 || t===8;
      dots(dense?4200:1750,.45,-106,.82,13);
      dots(dense?2700:1050,.37,94,1.24);
    }
    if(t===1 || t===4) dots(370,.76,-92,.42);
    if(t===7 || t===11) dots(880,.34,87,1.35);
    if(t===10) for(let j=0;j<240;j++){
      const x=rand()*64,y=rand()*64;
      dab(x,y,.34,.44,-75);dab(x,y+.24,.24,.21,140);
    }
    // Retain the baked key light. Restrict surface contrast on glass,
    // fruit and paper so details survive at both HUD and preview scale.
    const amount=[0,.55,.56,.64,.65,.60,.48,.34,.57,.75,.66,.48,.60,.72,.35][t];
    for(let y=row;y<row+size;y++) for(let x=col;x<col+size;x++) for(let c=0;c<3;c++){
      const j=(y*width+x)*3+c;
      pixels[j]=Math.round(160+(pixels[j]-160)*amount);
    }
  }
  await sharp(pixels,{raw:{width,height:width,channels:3}}).webp({quality:89}).toFile('assets/ui/loading/surfaces.webp');
}

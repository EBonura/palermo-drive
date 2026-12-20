// Street-facing civic buildings. Preserve the tile outlines, roof heights, courtyards
// and collision. Front elevation and a repeatable return share a small texture.
// OSM footprints from world/tiles, ordered clockwise in x,z. Edge is the
// street-facing side. Styles are interpretations, not surveyed elevations.
// https://turismo.cittametropolitana.pa.it/palazzo-fatta-aperto-in-occasione-di-eventi/
// https://www.giornalecittadinopress.it/il-real-teatro-santa-cecilia-di-palermo-la-storia/
// https://www.comune.palermo.it/ (Palazzo Conte Federico, Torre di Scrigno)
// https://musei.unipa.it/it/musei/museo-geologico-g-g-gemmellaro
import { begin, end, bx, gable, prism, panel, frame, groundRange, pairsOf, initShared, defMat, paintFacade, balus, rail } from './lmc-kit.js';

const sites = [
  ["w174497955","Palazzo Fatta",1,5,3,"#ede6d4","fatta",20.4,"#b6aaa4",[560.1,-219.8,593.8,-209.1,587.4,-192.0,554.5,-205.2,559.7,-218.6],[]],
  ["w230569684","Palazzo Villadorata-Galati",0,9,3,"#dab08a","galati",16.3,"#b9a69d",[-295.6,-622.8,-312.9,-655.6,-303.1,-660.5,-289.4,-667.7,-285.3,-659.7,-277.9,-645.3,-276.8,-643.1,-272.3,-634.7,-278.6,-631.7],[]],
  ["r2983172.0","Palazzo Tagliavia",4,7,5,"#d4c3ac","tagliavia",25.5,"#cab29e",[-364.6,-757.1,-359.9,-769.0,-329.3,-784.5,-308.1,-742.4,-347.4,-722.8],[[-346.2,-757.2,-331.7,-764.4,-324.1,-749.1,-338.6,-742.0]]],
  ["w234999664","Palazzo Chiaramonte-Bordonardo",3,5,3,"#d4bfa7","chiaramonte",14.9,"#b69484",[-743.3,-1815.9,-751.7,-1839.3,-729.2,-1847.2,-720.9,-1823.8],[]],
  ["r4781750.0","Palazzo Oneto di Sperlinga",2,7,3,"#e3dfd5","oneto",17.1,"#a58a7f",[30.7,-272.7,30.9,-286.0,31.0,-303.8,59.8,-302.1,60.2,-275.7,30.6,-272.1],[[47.9,-285.3,50.4,-286.7,50.5,-292.9,39.4,-293.0,39.1,-285.1]]],
  ["r20110967.0","Palazzo Santa Rosalia",3,5,3,"#c79872","rosalia",18.3,"#8a5d61",[-703.6,2.3,-690.2,19.9,-687.5,23.5,-681.6,31.2,-696.1,42.0,-713.1,19.6,-718.0,13.1],[[-696.5,15.9,-702.6,20.7,-698.3,26.2,-692.2,21.5]]],
  // Keep the projecting wing of Via Archirafi aligned with w81301770.
  // The two near-collinear frontage edges meet at 919.6,400.
  ["w81301770","Museo di Zoologia Döderlein",7,3,2,"#dfcdaa","zoo",13.8,"#c4aca2",[910.3,379.7,936.1,363.7,956.3,395.9,953.3,397.8,956.0,402.2,933.3,416.2,928.2,408.2,925.7,409.7,913.5,390.2,915.9,388.7],[]],
  ["w279881853","Palazzo Conte Federico",8,7,3,"#b09a7a","federico",17.2,"#bfada5",[-266.4,374.2,-258.2,372.8,-247.6,371.1,-240.7,369.3,-240.2,370.5,-233.0,368.0,-226.0,365.2,-223.4,370.8,-237.8,377.6,-269.6,382.9,-271.2,374.9],[]],
  ["w162450143","Museo di Geologia Gemmellaro",3,5,4,"#e7d6c2","geo",18.9,"#b2948f",[-176.5,733.8,-148.2,726.8,-139.0,744.0,-140.2,746.5,-152.5,749.1,-166.0,751.9],[]],
  ["w279882518","Teatro Santa Cecilia",10,3,2,"#c7ae93","cecilia",12.8,"#c4b0a0",[417.8,180.8,417.0,183.9,419.5,185.0,417.2,191.5,421.4,194.1,418.3,200.5,402.8,193.4,400.8,196.8,381.3,188.1,382.3,184.8,376.8,182.3,383.5,166.7],[]],
];

const labels = { cecilia:'REAL TEATRO SANTA CECILIA' };

// The Gemmellaro photograph shows the entrance, metal shutters, red panel
// and projecting university flag. The upper storeys follow the same rhythm.
// https://www.palermofelicissima.it/wp-content/uploads/2021/07/P7270149-scaled.jpg
// Archirafi has ochre plaster, green shutters and pale cornices. Its museum
// sign is an interpretation. The street photo does not identify number 16.
// https://commons.wikimedia.org/wiki/File:Via_archirafi.jpg
// https://www.unipa.it/strutture/museozoologia/
function museumFace(g,w,h,W,H,zoo,front){
  const floors=zoo?2:4, count=front ? (zoo?5:3) : 4, step=H/floors, pitch=W/count;
  const xs=Array.from({length:count},(_,i)=>(i+.5)*pitch);
  const trim=zoo?'#fff0cb':'#ede4d7', bands=[], rows=[];
  for(let j=0;j<floors;j++){
    const y=j*step;
    bands.push({y:y+step-.22,h:.16,c:trim});
    rows.push({xs:j || !front ? xs : xs.filter(x=>Math.abs(x-W/2)>1),
      y0:y+(zoo?1.27:1.06),y1:y+(zoo?4.87:3.82),w:zoo?1.72:2.07,
      fr:zoo ? .22 : .09,trim,shut:!zoo});
  }
  paintFacade(g,w,h,W,H,{base:zoo?'#e8c590':'#d7cdbf',trim,rows,bands,shut:'#8d8e8d',
    plinth:{h:.8,c:zoo?'#ad987e':'#b9af9d'},seed:923});
  g.save();
  g.scale(w/W,h/H);g.translate(W/2,H);
  function rect(x,y,b,d,c){g.fillStyle=c;g.fillRect(x,-y-d,b,d)}
  for(const x0 of xs){
    const x=x0-W/2;
    for(let j=0;j<floors;j++){
      if(front && !j && Math.abs(x)<.1)continue;
      const y=j*step;
      if(zoo){
        for(const s of [-1,1]){
          const u=x+s*1.23-.34;
          rect(u,y+1.26,.69,3.64,'#182f2e');
          for(let k=0;k<20;k++)rect(u+.07,y+1.38+k*.17,.55,.10,'#365949');
        }
        rect(x-1.18,y+4.98,2.36,.23,trim);
        rect(x-1.22,y+4.88,2.44,.1,'#866747');
      }else{
        // Alternating blind heights give the upper floors some depth.
        const gap=j && x>-.1 ? (j===2 && x>0 ? 1.63 : .79) : .38;
        rect(x-1.08,y+3.82,2.16,.11,'#776d60');
        rect(x-.99,y+1.06,1.98,gap,'#424852');
        rect(x-.035,y+1.06,.07,gap,'#1b2630');
        rect(x-.99,y+1.06+gap,1.98,.1,'#60594d');
      }
    }
  }
  if(!front){g.restore();return}
  rect(-1.58,0,3.16,3.48,zoo?'#3b3330':'#746d61');
  for(const x of [-1.38,.04]){
    rect(x,.16,1.34,2.3,zoo?'#204438':'#445668');
    if(zoo){
      rect(x+.08,1.91,1.18,.43,'#879895');
      rect(x+.08,.29,1.18,.57,'#182629');
      rect(x+(x<0?1.15:.11),1.06,.08,.59,'#efd9a0');
    }else{
      rect(x+.04,1.56,1.26,.85,'#7c919b');
      rect(x+.04,1.4,1.26,.1,'#a7aaa4');
      rect(x+.64,.16,.06,2.3,'#282925');
      rect(x+.18,1.09,.98,.09,'#eee6d8');
    }
  }
  rect(-1.4,2.62,2.8,.72,'#232931');
  for(let k=0;k<13;k++)rect(-1.36+k*.22,2.62,.054,.72,'#a8a697');
  if(zoo){
    rect(1.95,1.64,1.33,.87,'#173c54');
    g.font='bold .69px Arial';g.fillStyle='#f3e9ce';g.textAlign='center';
    g.fillText('16',2.61,-1.82);
  }
  g.restore();
}

// Reserve the bottom 80 pixels of the same atlas for the projecting sign
// and the flag. Both faces remain legible when approaching from either end.
function museumSigns(g,zoo){
  const ink=zoo?'#21443e':'#a62230', paper='#fff3da';
  g.save();g.translate(0,432);g.fillStyle=ink;g.fillRect(0,0,324,80);
  g.textAlign='center';g.fillStyle=paper;
  g.font='bold 13px Arial';g.fillText(zoo?'MUSEO DI ZOOLOGIA':'MUSEO GEOLOGICO',190,25);
  g.font='bold 31px Georgia';g.fillText(zoo?'DÖDERLEIN':'GEMMELLARO',190,58,230);
  g.lineWidth=2;g.strokeStyle=paper;g.beginPath();
  if(zoo){
    // Long bill and recurved neck, from the bird collection.
    g.moveTo(9,17);g.lineTo(29,12);g.bezierCurveTo(54,10,22,39,39,40);
    g.lineTo(65,40);g.quadraticCurveTo(39,67,24,47);
    g.bezierCurveTo(15,36,42,18,27,18);g.closePath();g.fill();
    g.moveTo(33,51);g.lineTo(27,69);g.moveTo(40,51);g.lineTo(41,69);
  }else{
    for(let i=0;i<=128;i++){
      const t=i*.107,r=2+t*2.04;
      g.lineTo(37+Math.cos(t)*r,39+Math.sin(t)*r);
    }
    for(let k=0;k<13;k++){
      const t=7.37+k*.48,r=2+t*2.04;
      g.moveTo(37+(r-12)*Math.cos(t),39+(r-12)*Math.sin(t));
      g.lineTo(37+r*Math.cos(t),39+r*Math.sin(t));
    }
  }
  g.stroke();
  g.fillStyle='#f3efe3';g.fillRect(324,0,60,80);
  g.fillStyle='#244a85';g.fillRect(324,0,13,80);
  g.font='bold 11px Arial';g.fillText('UniPa',360,24);
  g.fillStyle=ink;g.beginPath();g.arc(359,46,13,0,Math.PI*2);g.fill();
  g.fillStyle=paper;g.font='bold 16px Georgia';g.fillText(zoo?'Z':'G',359,52);
  g.restore();
}

function museumDoor(M,key,zoo,W,rise){
  const stone='#e5d7bf', metal=zoo?'#27463e':'#625f58';
  const b=(x0,x1,y0,y1,z0,z1,c)=>bx('flat',M,x0,x1,y0,y1,z0,z1,{c});
  // A shallow pavement step, followed by the stone threshold.
  b(-1.96,1.96,-.32,.23,0,1.17,'#b6ab98');
  b(-1.84,1.84,.23,.35,0,.61,stone);
  for(const s of [-1,1]){
    const x=1.55*s;
    b(x-.14,x+.14,0,3.46,.03,.29,stone);
    b(x-.18,x+.18,.17,.71,.03,.34,'#a89b85');
    b(x-.16,x+.16,3.22,3.45,0,.35,stone);
  }
  b(-1.8,1.8,3.4,3.56,0,.38,stone);
  b(-1.96,1.96,3.63,4.56,0,.18,metal);
  panel(key,3.88,.89,{M,p:[0,3.65,.19],uvk:[320/384,76/512],uvo:[2/384,2/512]});
  for(const h of [3.21,4.98])b(-2.14,-2.06,h,h+.07,.03,1.38,metal);
  for(const s of [-1,1])panel(key,1.19,1.7,{M,p:[-2.1+.013*s,3.28,.72],
    ry:s*Math.PI/2,uvk:[56/384,76/512],uvo:[326/384,2/512]});
  if(zoo){
    for(const x of [-W/2+.24,W/2-.24])b(x-.22,x+.22,0,2*rise,0,.24,stone);
    b(-W/2,W/2,rise-.18,rise+.12,0,.42,stone);
    b(-W/2,W/2,rise*2-.37,rise*2-.18,0,.38,stone);
    for(const x of [-2,-1,1,2])b(x*W/5-1.22,x*W/5+1.22,5,5.2,0,.29,stone);
  }
}

function elevation(g, w, h, W, H, n, floors, base, style, returnStyle) {
  const pitch = W / n, rise = H / floors;
  const xs = Array.from({length:n}, (_,i)=>(i+.5)*pitch);
  const galati=style==='galati'||returnStyle==='galati';
  const theatre = style === 'cecilia', castle = style === 'federico';
  const trim = theatre ? '#fff5de' : '#eadcc5';
  const rows = [], bands = [];
  for (let j=0;j<floors;j++) {
    const y = j*rise;
    bands.push({y:y+.04,h:.17,c:trim},{y:y+rise-.33,h:.14,c:trim});
    if (!j) {
      const all = theatre || style==='fatta' || style==='galati' || style==='tagliavia';
      const front = style && !all;
      rows.push({xs:front ? xs.filter(x=>Math.abs(x-W/2)>.1) : xs,
        kind:galati ? 'rect':'arch',y0:all?0:.65,y1:rise*.75,w:Math.min(2.5,pitch*.53)});
      if (front) rows.push({n:1,kind:'arch',w:Math.min(3,pitch*.76),trim:style==='oneto'?'#b78147':trim,fr:style==='oneto'?.48:.23,y0:0,y1:rise*.85,glass:'#382823'});
    } else if (castle) {
      rows.push({xs:xs.flatMap(x=>[x-.55,x+.55]),kind:'point',y0:y+.7,y1:y+rise*.74,w:.8,fr:.12});
    } else {
      rows.push({xs,kind:theatre?'arch':'rect',y0:y+(j===1 && style ? .25:.95),
        y1:y+rise*.73,w:Math.min(pitch*.43,2),ped:j===1,shut:!labels[style] && j>1 && pitch>3.5,
        balc:j>1 && style==='tagliavia'});
    }
  }
  paintFacade(g,w,h,W,H,{base,trim,rows,bands,shut:'#544e42',plinth:{h:rise*.92,c:galati?'#96938b':style==='fatta'?'#d5d3cc':'#b9a58c'},seed:n*57});
  if (style==='fatta') for (let i=1;i<5;i++) {
    g.fillStyle=trim;g.beginPath();g.arc(w*i/5,.49*h,11,0,Math.PI*2);g.fill();
    g.fillStyle='#789bb0';g.beginPath();g.arc(w*i/5,.49*h,8,0,Math.PI*2);g.fill();
  }
  if (galati) {
    // Courses stop at the shop openings.
    for(let i=0;i<=n;i++){
      const x=w*i/n;
      for(let y=h-rise*h/H;y<h;y+=8){
        g.fillStyle='#392e29a6';g.fillRect(x-.16*w/n,y,.32*w/n,1.5);
        g.fillStyle='#ebe3d5aa';g.fillRect(x-.16*w/n,y+1.5,.32*w/n,1);
      }
    }
  }
  if (labels[style]) {
    g.fillStyle='#44352d';g.textAlign='center';g.textBaseline='middle';
    g.font='bold 13px Georgia,serif';g.fillText(labels[style],w/2,h*.054,w*.88);
  }
}

function civic([id,name,front,n,floors,base,style,H,roof,p,courts]) {
  const ring=pairsOf(p), holes=courts.map(pairsOf);
  const x=ring.reduce((a,b)=>a+b[0],0)/ring.length, z=ring.reduce((a,b)=>a+b[1],0)/ring.length;
  const radius=Math.ceil(Math.max(...ring.map(([a,b])=>Math.hypot(x-a,z-b))))+2;
  function build() {
    initShared();
    const {avg,lo}=groundRange(ring);
    begin(avg);
    prism('flat',ring,lo-1,avg+H,{holes,c:base});
    prism('flat',ring,avg+H,avg+H+.12,{holes,c:roof});
    // Ridges in map coordinates from the aerial views. Leave the courts open.
    const ridge=(x,z,dx,dz,w,d,h,c)=>gable('flat','flat',frame(x,avg,z,dx,dz),w,d,H+.14,h,{c,wc:base,ov:0,th:.14});
    if(style==='tagliavia'){
      ridge(-341,-757, .9,-.43,9,34,1.42,'#be7049');
      ridge(-329,-737, .9,-.43,8,36,1.28,'#c97c50');
      ridge(-352,-742, .43,.9,7,15,1.12,'#aa664c');
      ridge(-321,-758, .43,.9,8,15,1.22,'#be7348');
    }
    if(style==='chiaramonte'){
      ridge(-742,-1829,.33,.94,8,20,1.24,'#b16b47');
      ridge(-732,-1838,.94,-.33,14,10,1.82,'#b87755');
      ridge(-730,-1828,.94,-.33,7,14,1.12,'#c18161');
    }
    if(style==='rosalia')ridge(-695,29,.59,.81,16,13,1.7,'#a24e45');
    if(style==='zoo'){
      ridge(938,389,.54,.84,7,36,1.1,'#b57758');
      ridge(930,394,.54,.84,7,35,1.05,'#9b6850');
    }
    const key='civic-'+style, rise=H/floors;
    const length=i=>Math.hypot(...ring[i].map((v,k)=>v-ring[(i+1)%ring.length][k]));
    // Top of the atlas carries the main elevation. The next strip wraps
    // horizontally on the returns, so the windows keep their proportions.
    const zoo=style==='zoo', museum=zoo || style==='geo';
    const faceHeight=museum ? 272 : 320, returnHeight=museum ? 160 : 192;
    defMat(key,384,512,[1,1],(g,w,h)=>{
      g.save();g.beginPath();g.rect(0,0,w,faceHeight);g.clip();
      if(museum) museumFace(g,w,faceHeight,length(front),H,zoo,true);
      else elevation(g,w,faceHeight,length(front),H,n,floors,base,style);
      g.restore();
      g.save();g.translate(0,faceHeight);
      if(museum) museumFace(g,w,returnHeight,16,H,zoo,false);
      else elevation(g,w,returnHeight,16,H,4,floors,base,null,style);
      g.restore();
      if(museum) museumSigns(g,zoo);
    });
    for (let i=0;i<ring.length;i++) {
      const [a,b]=ring[i], [c,d]=ring[(i+1)%ring.length], W=length(i);
      if(W<1.5) continue;
      const M=frame((a+c)/2,avg,(b+d)/2,d-b,a-c);
      const main=i===front, l=W/2;
      panel(key,W,H,{M,p:[0,0,.045],uvk:main?[1,(faceHeight-4)/512]:[Math.max(1,Math.round(W/4))/4,(returnHeight-4)/512],
        uvo:[0,(512-faceHeight-(main?0:returnHeight)+2)/512]});
      bx('flat',M,-l,l,H-.23,H+.14,-.12,.28,{c:'#eadcc5'});
      if(!main){
        // Continue the plinth and string-course around the exposed returns.
        if(W>3 && ['galati','geo','federico'].includes(style)){
          bx('flat',M,-l,l,rise-.34,rise-.06,-.04,.19,{c:style==='galati'?'#82786b':'#9e825e'});
          bx('flat',M,-l,l,rise-.06,rise+.16,-.04,.29,{c:'#d7c6ab'});
        }
        continue;
      }
      if(museum){
        museumDoor(M,key,zoo,W,rise);
        continue;
      }
      const band=(a,b,y,depth)=>bx('flat',M,a,b,y-.2,y+.03,-.05,depth,{c:'#e5d5b9'});
      band(-l,l,rise,.32);
      if(style==='cecilia' || style==='oneto') {
        for(let k=0;k<=n;k++) {
          const u=(W-.8)*(k/n-.5);
          bx('flat',M,u-.22,u+.22,0,H-.86,0,.24,{c:'#ecdfc5'});
          for(const y of [rise-.2,H-.86]) band(u-.37,u+.37,y,.35);
        }
      }
      if(style==='federico'||style==='oneto'){
        for(const y of style==='federico'?[rise,2*rise]:[rise]){
          band(-1.63,1.63,y,.91);
          rail(M,3.22,1,{p:[0,y,.88]});
          for(const x of [-1.25,1.25])bx('flat',M,x-.13,x+.13,y-.64,y-.2,0,.68,{c:'#b69870'});
        }
      } else if(style==='fatta'||style==='cecilia') {
        band(-l+.25,l-.25,rise,1.08);
        balus(M,W-.5,1,{p:[0,rise,1]});
      } else if(!labels[style] && style!=='federico') {
        const width=Math.min(W-1,W*3/n);
        band(-width/2,width/2,rise,.92);
        rail(M,width,1,{p:[0,rise,.86]});
      }
    }
    return end(name);
  }
  return {name,x,z,radius,skipIds:[id],build};
}
export const CIVIC_EXTRA=sites.map(civic);

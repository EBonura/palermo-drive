const skin='#c48159';
export function dressWanderer(spec) {
  spec.skin=skin;
  if (spec.game.top==='linen') {
    spec.shirt='#fff4dd';
    spec.pants='#533229';
    spec.shoeColor='#422b28';
  }
}

// Portrait details on the existing crowd tile. The recorded head UV spans
// 256 by 128 units and sits one row above the costume.
export function paintWanderer(g,rect,shape,linen) {
  g.save();
  g.translate(0,-128);
  const brow='#44271e';
  // Smooth forehead, laughter lines and a grizzled jaw below a dark moustache.
  rect(skin,72,1,112,116);
  for(const side of [-1,1]){
    g.save();
    g.translate(128,0);
    g.scale(side,1);
    shape('#60453b',0,94,20,95,34,88,46,76,53,61,58,69,49,104,36,119,0,127);
    shape('#aba397',0,108,12,106,24,99,21,105,38,92,34,99,48,82,47,91,51,88,50,112,29,128,0,128);
    shape('#d9d3cb',0,113,8,109,7,115,18,108,16,114,32,103,25,115,38,108,33,117,48,107,40,127,0,127);
    shape('#714e42',0,104,7,104,4,110,0,109);
    shape('#a95f42',5,72,15,69,31,66,24,75,14,76);
    shape('#ffeed7',5,61,11,55,23,55,28,59,22,65,12,66);
    rect('#573829',11,55,10,10);
    rect('#201b19',13,55,7,9);
    rect('#fff3db',12,55,4,4);
    shape('#4e281e',4,59,11,53,20,52,30,56,32,59,21,56,12,56);
    shape(brow,4,41,15,37,25,38,34,44,23,43,14,43,6,46);
    shape('#a36043',29,61,39,57,33,62,40,65);
    shape('#ab5934',19,80,27,85,31,96);
    shape('#302225',0,99,0,90,15,90,12,98,6,101);
    shape('#fff2db',0,96,0,91,14,91,10,95);
    shape(brow,0,85,5,82,19,85,25,95,16,90,5,90,0,91);
    shape('#857369',0,84,5,83,14,85,7,86);
    g.restore();
  }
  g.restore();
  rect('#dfded9',224,256,32,128);
  rect('#373335',224,256,14,128);
  paintGuide(g);
  if(!linen)return;
  for (const x of [47,86,154,195]){
    shape('#a990704d',x,28,x+9,82,x+6,100);
    shape('#8e745236',x+3,111,x+10,84,x+9,108);
  }
  rect('#412d24',0,109,256,19);
  rect('#201c1b',0,110,256,10);
  rect('#bfa989',119,109,18,11);
  rect('#362b27',122,111,12,6);
  for(const x of [84,107,146,168])rect('#643e2d',x,108,5,16);
}

// Reuse the hair tile of the bald look for the cover. Broad shapes stay
// legible on a 48 px atlas patch even at phone resolution.
function paintGuide(g) {
  g.save();
  g.translate(192,128);
  g.scale(.5,1);
  const r=(color,...args)=>{g.fillStyle=color;g.fillRect(...args)};
  r('#f5dfba',0,0,128,128);
  r('#2f3839',0,0,6,128);
  r('#d8b993',6,0,5,128);
  r('#60b9ab',12,95,116,33);
  for(let i=0;i<12;i++)r('#9cccc0',12+10*i,89+6*Math.sin(i*6.9),11,12);
  r('#2c3938',86,5,36,32);
  r('#536875',91,11,26,25);
  r('#dae2c6',100,14,8,21);
  r('#cf8151',100,7,9,7);
  r('#bb907a',12,35,74,3);
  g.fillStyle='#873c24';
  g.font='bold 15px serif';
  g.fillText('STRATI STRATIZZI',13,30,70);
  g.fillStyle='#584a3c';
  g.beginPath();g.arc(31,62,22,Math.PI,Math.PI*2);g.fill();
  r('#584a3c',9,62,44,64);
  r('#145f5b',14,63,34,57);
  r('#03bdb7',19,66,26,54);
  r('#079293',30,66,4,54);
  r('#d3af76',23,88,5,4);
  r('#896049',93,66,16,8);
  r('#414137',98,60,6,8);
  r('#53362a',69,76,9,11);
  r('#263333',67,84,9,33);
  r('#fff7dc',73,84,9,24);
  r('#9f715c',64,117,17,4);
  g.restore();
}

// Twelve spare near-LOD triangles. All eight corners collapse while walking,
// riding or in a live pose. The first 512 triangles still fit a single draw.
export function guideCorners(corners,offset,first,x,y,cols,rows,half) {
  const faces=[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
  for(const [i,face] of faces.entries()){
    for(const k of [0,1,2,0,2,3]){
      const u=i===0 ? (k===0||k===3 ? 388:508) : (i===2 ? 387:451);
      const v=i===0 ? (k<2 ? 380:260) : 270;
      corners[offset++]=half((x+u/512)/cols);
      corners[offset++]=half((y+1-v/512)/rows);
      corners[offset++]=half([1,.68,.6,.8,.91,.55][i]);
      corners[offset++]=half(first+face[k]);
    }
  }
}

export function guidePose(positions,start,point,bones,half) {
  // Keep the front cover upright while the hand rocks with his breathing.
  const palm=point.set(.081,-.251,.065).applyMatrix4(bones[9].matrixWorld);
  for(let i=0;i<8;i++){
    const left=i%4===0||i%4===3, top=i%4>1, back=i>3;
    positions[start++]=half(palm.x+(left?-.147:.046)+(top?.056:0)-(back?.009:0));
    positions[start++]=half(palm.y+(top?.254:-.021)+(left?.03:0));
    positions[start++]=half(palm.z+(left?.025:-.014)-(top?.025:0)-(back?.042:0));
    start++;
  }
}

// Work in bind space before the baker deduplicates the rings, so both LODs
// and the live skeleton use the same silhouette. No extra vertices.
export function fitWanderer(mesh,cap) {
  const {position,skinIndex,uv}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    if (skinIndex.getX(i)===2 && y<1.53) {
      if (uv.getX(i)>.875 && uv.getY(i)<.25){
        // Move the stud to his right lobe, tucked against the ear.
        position.setXYZ(i,-.183-(x-.19)*.55,1.39+(y-1.415)*1.42,z-.041);
      } else {
        const beard=Math.max(0,(1.41-y)/.15);
        position.setXYZ(i,x*.95,y-.011*beard,z+.057*beard);
      }
    } else if (!cap && skinIndex.getX(i)===2){
      const crown=y>1.62;
      position.setXYZ(i,x*(crown?.64:.89),y+.012,z*(crown?.75:1));
    }
  }
}

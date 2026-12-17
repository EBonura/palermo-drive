// Existing authored models. The keys identify single-use, painted façades or
// named architectural parts. Never change shared wall, stone or roof atlases.
// Values are in photo-register order: survey index, material, mineral wash,
// number of bays and height of the main shadow break from the ground (%).
const finishes = [
  [82,'eCaFront','sand',3,61],[83,'bjPsFront','rose',3,67],[84,'bkMiFront','lime',3,60],
  [85,'pdWall','grey',1,31],[86,'gaAnFront','tufa',1,56],[87,'c1NapolFront','tufa',1,55],
  [88,'caFront','honey',3,58],[89,'brMmWall','lime',1,75],[90,'erRed','red',0,0],
  [92,'rmF','rose',3,54],[93,'bissF','grey',1,66],[94,'duoFront','lime',3,54],
  [96,'c3Colleg','cream',0,0],[99,'c2Valdese','honey',0,0],[100,'brTsFront','clay',3,55],
  [102,'x2Trin','sand',0,0],[103,'bostDome','honey',0,0],[104,'siFront','cream',3,51],
  [105,'bjCrFront','honey',3,53],[106,'biSlF','honey',3,51],[107,'bjPpFront','tufa',3,64],
  [109,'crFront','honey',3,57],[110,'biMoF','sand',3,84],[111,'bnroFront','red',3,58],
  [112,'sdFront','honey',3,51],[113,'sfFront','sand',1,53],[114,'anFront','clay',3,55],
  [115,'smFront','cream',3,54],[116,'sbFront','grey',3,52],[117,'bkAnFront','honey',3,49],
  [118,'luF','grey',3,56],[119,'euFront','rose',3,61],[120,'maCaFront','lime',3,57],
  [121,'c1LorenzoWall','rose',1,0],[125,'c3Gesu','tufa',0,0],[127,'aqLettera','cream',0,0],
  [128,'onChUp','cream',1,65],[129,'stBlock','rose',1,50],[130,'mtFront','tufa',3,52],
  [131,'bpGBFace','sand',1,0],[132,'bsSf','rose',1,23],[133,'bnnaFront','honey',1,76],
  [134,'mgFront','tufa',3,64],[135,'brScFront','grey',3,20],[138,'bnveFront','tufa',1,0],
  [139,'eSpNave','honey',1,0],[140,'saF','tufa',0,0],[142,'bpSSBrick','clay',0,0],
  [143,'sgConc','grey',0,0],[144,'owPace','honey',3,47],[146,'brSlFront','lime',3,68],
  [150,'c1PaolaFront','sand',3,60],[151,'bmSFront','honey',3,55],[152,'c1CapoFront','cream',3,55],
  [153,'bkMeFront','rose',1,0],[154,'bmGFront','grey',3,56],[158,'btLb','sand',0,0],
  [159,'btSmW','lime',1,60],[161,'svFront','grey',3,50],[163,'c1OlivetoFront','clay',3,51],
  [164,'c1ChiaraFront','lime',1,0],[166,'grF','grey',3,50],[167,'bpSNTower','tufa',1,0],
  [168,'sanFront','rose',3,53],[170,'c3AltoCapp','cream',3,37],[171,'bkSfFront','rose',3,56],
  [173,'ocqConc','cream',0,0],[174,'olivaFront','sand',0,0],[175,'brSmFront','grey',3,37],
  [176,'scFront','honey',3,59],[177,'gvFront','cream',3,65],[178,'orF','sand',1,70],
  [180,'vvFront','rose',3,48],[181,'anF','lime',3,67],[182,'caDome','glaze',0,0],
  [183,'bpSAFront','cream',1,0],[185,'brSrFace','lime',3,0],[186,'btSc','sand',0,0],
  [188,'saFront','rose',1,47],[189,'niNfFront','clay',3,54],[191,'bmOFront','sand',1,48],
  [192,'bmMFront','lime',1,63],[196,'bosgFront','honey',3,53],[198,'bpSEFront','lime',4,0],
  [200,'bsMaFront','cream',1,72],[201,'c2NeriStone','lime',0,0],[202,'c2Cosma','lime',0,0],
  [203,'vbAgFront','cream',1,72],[204,'c2Grazie','honey',0,0],[206,'moChFront','lime',3,60],
  [208,'tnFront','rose',3,51],[209,'anMiFront','grey',3,52],[210,'maTower','tufa',1,52],
  [212,'biScF','grey',3,56],[213,'soF','rose',3,48],[214,'gsFront','lime',3,51],
  [215,'tbFront','honey',3,55],[216,'c3Baida','tufa',0,0]
];
const spec=new Map(finishes.map(row=>[row[1],row]));
const palette={
  cream:'#edcf97', tufa:'#ae7742', lime:'#fff8e8', grey:'#858591', honey:'#d49337',
  rose:'#e5a184', sand:'#bc946b', clay:'#915837', red:'#c13016', glaze:'#449ab3'
};
// Baked in the existing texture paint job, including context restoration.
// No texture reads, added textures, materials, geometry or render passes.
export function finishChurch(g,w,h,key) {
  const row=spec.get(key);
  if(!row)return;
  const [, ,tone,bays,order]=row;
  g.save();
  g.globalCompositeOperation='soft-light';
  g.globalAlpha=tone==='glaze'?.24:.37;
  g.fillStyle=palette[tone];g.fillRect(0,0,w,h);
  g.globalAlpha=1;
  g.globalCompositeOperation='multiply';
  if(bays) {
    const glow=g.createLinearGradient(0,0,w,0);
    for(let i=0;i<bays;i++) {
      glow.addColorStop(i/bays,'#d4c7b9');
      glow.addColorStop((i+.09)/bays,'#f4efe8');
      glow.addColorStop((i+.24)/bays,'#ffffff');
      glow.addColorStop((i+.88)/bays,'#fffdfa');
    }
    glow.addColorStop(1,'#d4c7b9');g.fillStyle=glow;g.fillRect(0,0,w,h);
    const foot=g.createLinearGradient(0,.76*h,0,h);
    foot.addColorStop(0,'#ffffff');foot.addColorStop(.77,'#e5dfd8');foot.addColorStop(1,'#afa5a0');
    g.fillStyle=foot;g.fillRect(0,h*.76,w,h*.24);
  }
  if(order) {
    const y=h*(1-order/100);
    const cast=g.createLinearGradient(0,y-h*.028,0,y+h*.065);
    cast.addColorStop(0,'#fff'); cast.addColorStop(.32,'#d2c4b5');cast.addColorStop(1,'#fff');
    g.fillStyle=cast;g.fillRect(0,y-h*.028,w,h*.093);
  }
  g.restore();
}

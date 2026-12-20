// One wardrobe atlas for the city. Keys are the existing cast IDs in
// assets/peds/sprites.js, so the area's dress code still controls the crowd.
export const looks=[];
export const handProps=[];
const costumes=[], cast=Object.create(null);
function outfit(ids,body,top,topCol,botCol,hair,extra={},costume=''){
  const i=looks.length;
  looks.push({body,top,topCol,botCol,hair,...extra});
  costumes.push(costume);
  if (ids.startsWith('shaka_')) handProps[i]='mic';
  if (ids==='wanderer'||ids==='wanderer_tweed') handProps[i]='phone';
  for(const id of ids.split(' ')) (cast[id]??=[]).push(i);
}
const M='male', F='female';
const elder={old:true,hairCol:'gray',shoeCol:'brown'};
const boots={shoes:'boots',shoeCol:'black'};

// Street, work and school
outfit('ragazzo2 teen nightboy2 ragazzo amico1_tuta tuta dogwalker nightboy motorino',M,'polo','teal','navy','quiff',{skin:'bronze'});
outfit('nightgirl nightgirl2 teen2 signora signora2 borsa shopper vendor2',F,'polo','red','black','bob',{bottom:'skirt',hairCol:'chestnut',earring:true});
outfit('ragazzo2 teen nightboy2 dj hooded amico1_giacca',M,'bomber','black','gray','buzz',{hat:'cap',hatCol:'black',eye:'green',chain:true});
outfit('nightgirl nightgirl3 signora signora2 teen2 motorina nightgirl2 borsa shopper mamma',F,'tshirt','sky','navy','bun',{hairCol:'dark_brown',skin:'brown'});
outfit('ragazzo2 teen skinny nightboy2 amico2_giacca glam3',M,'tshirt','yellow','charcoal','curlys',{skin:'brown',beard:'stubble',earring:true});
outfit('nightgirl nightgirl2 teen2 signora signora2 shopper borsa',F,'long','forest','tan','wavy',{skin:'light',hairCol:'ginger',glasses:'tortoise',shoeCol:'brown'});

outfit('nonna nonna2',F,'long','black','black','bob',{...elder,hat:'fazzoletto',glasses:'round',bottom:'skirt'});
outfit('nonna2 nonna3 dogwalker2',F,'long','maroon','navy','bun',{...elder,hairCol:'white',bottom:'skirt',skin:'amber',earring:true});
outfit('coppola coppola2 nonno_gilet',M,'longpolo','sky','brown','sidepart',{...elder,hat:'coppola',braces:true,beard:'moustache'});
outfit('nonno coppola2 suit2',M,'longpolo','gray','charcoal','balding',{...elder,glasses:'rect',skin:'light'});
outfit('kid scuola',M,'tshirt','yellow','blue','cowlick',{bottom:'shorts',hat:'cap',hatCol:'blue'},'school');
outfit('kid2',F,'tshirt','pink','blue','pony',{bottom:'shorts',hairCol:'chestnut',shoeCol:'red'},'school');

outfit('suit amico1_giacca cocchiere',M,'longpolo','navy','navy','sidepart',{shoeCol:'black',hairCol:'dark_brown'},'tie');
outfit('cameriere',M,'longpolo','white','black','short',{shoeCol:'black'},'waiter');
outfit('priest',M,'long','black','black','balding',{...elder,glasses:'round',shoeCol:'black'},'priest');
outfit('suora',F,'long','charcoal','charcoal','bob',{hat:'fazzoletto',bottom:'skirt',shoeCol:'black'},'nun');
outfit('carabiniere',M,'longpolo','navy','navy','buzz',{...boots,hat:'cap',hatCol:'navy'},'carabinieri');
outfit('vigile',M,'polo','sky','navy','short',{...boots,hat:'vigile',beard:'moustache'},'vigile');

outfit('vendor macellaio amico1_mercato',M,'tshirt','white','charcoal','balding',{...boots,skin:'bronze',beard:'full'},'butcher');
outfit('fruttivendolo pescivendolo amico2_mercato carrettiere',M,'polo','blue','navy','curlys',{...boots,hat:'coppola',beard:'stubble'},'market');
outfit('mamma vendor2 shopper',F,'long','white','navy','wavy',{earring:true,hairCol:'dark_brown',skin:'amber'},'market');
outfit('ragazzo ragazzo2 teen nightboy tuta wheelchair healed dogwalker3 skinny',M,'tshirt','red','navy','buzz',{skin:'taupe',chain:true,beard:'goatee'});
outfit('dogwalker amico2_tuta tuta ragazzo',M,'polo','green','tan','none',{skin:'olive',beard:'full',glasses:'rect'});
outfit('tourist tourist2 client',M,'polo','sky','tan','short',{bottom:'shorts',hat:'straw',glasses:'tortoise',skin:'light',hairCol:'blonde'},'camera');

// Beach, sports, stadium and nightlife
outfit('swim_m jogger summer_m motorino beach_m',M,'sleeveless','teal','orange','buzz',{bottom:'shorts',skin:'brown',leftArm:'Marina'});
outfit('summer_m swim_m amico1_mondello amico2_mondello beach_m',M,'sugo','white','blue','none',{bottom:'shorts',beard:'stubble',skin:'bronze',rightArm:'anchor'});
outfit('swim_w jogger2 summer_w',F,'sleeveless','red','black','pony',{bottom:'shorts',skin:'bronze',hairCol:'light_brown',rightLeg:'heart'});
outfit('swim_w2 jogger2 teen2',F,'sleeveless','blue','sky','curlyl',{bottom:'shorts',skin:'black',earring:true});
outfit('beach_w summer_w',F,'vneck','white','pink','long',{bottom:'skirt',hat:'straw',hairCol:'blonde',eye:'blue',glasses:'round'});
outfit('tifoso tifoso2 tifoso_kid amico1_rosanero amico2_rosanero',M,'tshirt','rosanero','black','quiff',{scarf:true,leftArm:'Rosanero'},'fan');
outfit('tifosa',F,'tshirt','rosanero','black','bun',{hat:'cap',hatCol:'pink',scarf:true},'fan');
outfit('tifoso_nonno',M,'polo','rosanero','charcoal','short',{...elder,hat:'coppola',scarf:true},'fan');
outfit('signora shopper teen2 nightgirl nightgirl2 nightgirl3 glam1 glam2',F,'vneck','pink','black','long',{bottom:'skirt',hairCol:'platinum',chain:true,skin:'amber'});
outfit('metal_long metal_leather',M,'metal','black','black','wavy',{...boots,beard:'goatee',rightArm:'Blackwork'});
outfit('metal_bald metal_vest',M,'sleeveless','black','charcoal','none',{...boots,beard:'full',leftArm:'Blackwork',rightArm:'Marina',chain:true});
outfit('metal_f metal_f2 nightgirl3',F,'metal','black','black','lob',{...boots,bottom:'skirt',hairCol:'purple',leftArm:'Giardino',skin:'light'});

// The authored cast in assets/peds/sprites.js has fixed costumes. Keep
// these rows out of the random street pool, including during a fight.
outfit('wanderer',M,'polo','sky','tan','none',{skin:'taupe',beard:'full',hairCol:'gray',earring:true,rightArm:'Marina'},'linen');
outfit('wanderer_tweed',M,'longpolo','gray','charcoal','none',{skin:'olive',beard:'full',hairCol:'gray',earring:true,hat:'coppola',hatCol:'gray'},'tweed');
outfit('founder',M,'tshirt','white','navy','none',{skin:'light',beard:'full',hairCol:'dark_brown',bottom:'shorts',shoeCol:'black'},'folk');
outfit('shaka_jahmento',M,'long','yellow','charcoal','curlyl',{skin:'light',hairCol:'light_brown',beard:'full',shoeCol:'blue'},'hoodie');
outfit('shaka_br1',M,'long','red','tan','buzz',{skin:'light',hat:'straw',hatCol:'tan',beard:'full'},'track');
outfit('shaka_lorre',M,'long','green','blue','buzz',{...boots,skin:'light',hat:'cap',hatCol:'black',beard:'full'},'varsity');
outfit('shaka_marcolizzo',M,'bomber','black','black','buzz',{skin:'light',beard:'full',hat:'cap',hatCol:'black',shoeCol:'black'},'leather');
outfit('mr_prince',M,'longpolo','navy','black','sidepart',{...elder,skin:'light',hairCol:'white',beard:'full',shoeCol:'black'},'host');

// Give common street roles a wider choice of the already baked faces,
// haircuts and silhouettes. Copy the original options before extending any
// pool so work uniforms and named characters cannot leak into another role.
function shareOutfits(ids, sources) {
  const rows = [...new Set(sources.split(' ').flatMap(id => cast[id]))];
  for (const id of ids.split(' ')) cast[id] = [...new Set([...cast[id], ...rows])];
}
shareOutfits('ragazzo ragazzo2 teen nightboy nightboy2 tuta skinny dogwalker dogwalker3', 'ragazzo ragazzo2');
shareOutfits('signora signora2 borsa shopper nightgirl nightgirl2 nightgirl3 teen2', 'signora teen2');
shareOutfits('nonna nonna2 nonna3 dogwalker2', 'nonna2');
shareOutfits('nonno coppola coppola2 nonno_gilet', 'coppola2');
shareOutfits('swim_w swim_w2 summer_w jogger2', 'jogger2');
shareOutfits('beach_w', 'summer_w');
shareOutfits('jogger', 'summer_m');
// A pub can spawn several customers of the same type at a single table.
shareOutfits('metal_f metal_f2', 'glam1 motorina');
shareOutfits('metal_bald metal_vest metal_long metal_leather', 'metal_bald metal_long hooded');

export const cloth=[0x263552,0x422f46,0x262431,0x674739,0xc99d76,0x4774ac,0x425943,0x878da0,
  0xf5e7d5,0xf2ac31,0xf16034,0xbd274a,0x2da19a,0x9266bb,0xe778a1,0x8ac8e6];
// Keep uniforms, team colours and band prints intact.
export const dyed=looks.map((look,i)=>!costumes[i] || costumes[i]==='camera' || costumes[i]==='school');
// Mix the outfit into the shared identity so a couple sharing one entity
// doesn't also have identical clothes, height and build. Never use slot,
// distance, pose, frame number or a local random seed.
export function wardrobeSeed(row,identity) {
  const n=(identity|0)^Math.imul(row+1,0x315acbbd);
  const h=Math.imul(n^(n>>>16),0x7feb352d);
  return (h^(h>>>15))>>>0;
}
export function wardrobeCode(row,identity,seed=wardrobeSeed(row,identity)) {
  if(!dyed[row]) return row;
  const top=seed>>>28;
  // Mostly denim and neutrals, with a handful of brighter trousers.
  let bottom=(seed>>>16)&((seed&3) ? 7 : 15);
  if(top===bottom)bottom^=4;
  // Low six bits select geometry. Two four-bit colours ride in the
  // existing instance float, with no new buffers or network fields.
  return row+64*(1+top+16*bottom);
}

// The actor's existing size already includes the street's +/-4% jitter.
// Height and girth use separate bits to produce both short, stocky people
// and tall, slim ones. Fixed props need their original hand/seat anchors.
export function variedBuild(row,id) {
  return dyed[row] && id!=='wheelchair' && id!=='mamma' && id!=='dogwalker'
    && id!=='dogwalker2' && id!=='dogwalker3';
}
export const stature=seed=>.955+((seed>>>4)&15)*.006;
export const breadth=seed=>.88+((seed>>>8)&15)*.022;

export function lookIndex(variant,identity){
  const options=cast[typeof variant==='string'?variant:variant?.id];
  // Mix the full shared ID. Nearby slots and network IDs often repeat low bits.
  const mixed=Math.imul((identity|0)^(identity>>>16),0x9e3779b1);
  const hash=(mixed^(mixed>>>16))>>>0;
  return options ? options[hash%options.length] : hash%6;
}

// Painted once on the original torso tile before the crowd atlas is baked.
export function paintRole(index,canvas){
  const role=costumes[index];
  if(!role)return;
  const g=canvas.getContext('2d');
  g.save();g.translate(0,128);g.scale(2,1);
  const ink='#191a25',ivory='#fff6df',gold='#ffc456',red='#ae233a';
  const rect=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  const shape=(color,...pts)=>{
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);
    g.closePath();g.fill();
  };
  // Face details on the original head tile.
  if(['track','varsity','leather'].includes(role)){
    rect(ink,75,-78,106,7);
    for(const x of [81,135]){rect(ink,x,-79,40,20);rect('#777686',x+5,-76,24,3)}
  }
  if(role==='linen'||role==='tweed'){
    rect('#40332e',105,-42,46,6);
    for(const x of [71,180])rect(ivory,x,-55,5,12);
  }
  switch(role){
    case 'tweed':
      for(let x=0;x<256;x+=12)rect('#17172940',x,0,2,128);
      for(let y=0;y<128;y+=9)rect('#f2dcc436',0,y,256,2);
      shape('#353341',88,0,126,32,166,0,128,111); break;
    case 'linen':
      shape('#ac794f',111,10,145,10,128,41);
      rect(ink,124,28,8,4); break;
    case 'hoodie':
      for(const x of [111,143])rect(ivory,x,17,3,39);
      rect('#ad671966',94,82,68,24);
      rect('#ccbdab',104,-42,48,9); break;
    case 'varsity':
      for(const x of [0,64])rect('#191b26',x,x?321:129,62,x?45:92);
      rect('#268657',0,337,64,10);
      rect(ivory,127,17,3,111);rect(ivory,0,116,256,6);rect(ivory,142,39,12,18);break;
    case 'track':
      for(const x of [86,92,161,167])rect(ivory,x,5,3,110);
      rect(ivory,127,17,3,111);break;
    case 'leather':
      shape(ivory,101,15,155,15,142,107,114,107);break;
    case 'host':
      rect(ink,125,17,6,35);rect('#454158',0,115,256,6);break;
    case 'carabinieri': case 'vigile': {
      const police=role==='carabinieri';
      rect(ink,0,99,256,12);rect(gold,120,99,16,12);
      for(const x of [86,149]){
        rect(ink,x,9,21,11);rect(gold,x+5,12,11,4);
      }
      rect(ink,145,40,19,12);rect(gold,147,42,15,7);
      if(police){
        shape(ivory,91,2,104,2,167,100,154,100);
        rect(red,0,92,256,5);
      }else shape(ink,123,19,133,19,136,66,128,79,120,66);
      break;
    }
    case 'priest': case 'nun':
      rect(role==='priest'?ink:ivory,99,1,58,22);
      rect(ivory,119,10,18,13);
      rect(gold,125,36,6,37);rect(gold,116,46,24,6);
      break;
    case 'waiter': case 'tie':
      shape(ivory,99,2,157,2,128,89);
      if(role==='waiter'){
        shape(ink,80,17,103,4,128,85,153,4,176,17,176,127,80,127);
        shape(red,112,12,144,30,144,12,112,30);
      }else shape(red,122,9,134,9,132,20,139,68,128,90,117,68,124,20);
      break;
    case 'market': case 'butcher': {
      const cloth=role==='butcher'?red:'#234578';
      for(const x of [102,147])rect(cloth,x,0,8,58);
      rect(cloth,91,41,74,86);rect(cloth,0,85,256,9);
      rect('#12112777',106,74,44,32);
      rect(ivory,106,74,44,5);
      break;
    }
    case 'camera':
      shape(ink,100,1,105,1,126,60,121,60);
      shape(ink,156,1,151,1,130,60,135,60);
      rect(ink,101,58,54,35);rect('#b4b5b1',103,59,50,8);
      rect('#838086',116,65,24,24);rect('#182334',120,68,16,17);
      break;
    case 'school':
      for(const x of [90,155])rect('#273663',x,0,11,107);
      for(const x of [0,215]){rect('#273663',x,12,41,99);rect(red,x,57,41,45)}
      break;
    case 'fan':
      rect(ink,0,111,256,12);
      for(const x of [0,247])rect(ink,x,26,9,59);
      rect(ink,233,26,17,9);
      rect(ink,101,37,16,19);rect('#ffc456',105,41,8,8);
      break;
  }
  g.restore();
}

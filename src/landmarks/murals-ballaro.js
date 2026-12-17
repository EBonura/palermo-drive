// Original canvas illustrations. Photo URLs are references for the gallery only.
function brush(g, w, h, width, height, ground) {
  g.scale(w / width, h / height);
  g.fillStyle = ground;
  g.fillRect(0, 0, width, height);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const paint = (color, path, stroke, size = 2) => {
    if (color) { g.fillStyle = color; g.fill(path); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = size; g.stroke(path); }
  };
  return {
    path: (color, d, ...outline) => paint(color, new Path2D(d), ...outline),
    oval(color, x, y, a, b, ...outline) {
      const p = new Path2D();
      p.ellipse(x, y, a, b, 0, 0, 2 * Math.PI);
      paint(color, p, ...outline);
    },
  };
}

function rosalia(g, w, h) {
  const ink = '#653728', flesh = '#d7996f', light = '#ffdda2';
  const {path, oval} = brush(g, w, h, 400, 600, '#e2b583');
  const gold = g.createLinearGradient(85, 0, 321, 0);
  ['#eab24c','#ffdf7a','#f7c859','#ffe08a'].forEach((c,i) => gold.addColorStop(i/3,c));
  path(gold, 'M85 588V131A115 115 0 0 1 315 131V588Z', ink);
  oval('#fff7df',200,123,71,71,ink,5);
  g.fillStyle = ink;
  g.font = 'bold 21px serif';
  g.textAlign = 'center';
  for (const [t,x,y] of [['VIVA',200,44],['SAN',115,196],['TA',109,218],['ROSA',278,196],['LIA',292,218]]) {
    g.fillText(t,x,y,54);
  }
  const habit = 'M131 585L137 409Q105 361 111 328L127 242Q131 219 178 191L219 183Q267 197 272 224L292 334Q294 356 263 408L272 585Z';
  path('#895a41',habit,ink);
  g.save();
  g.clip(new Path2D(habit));
  for (let y=184; y<590; y+=17) for (let x=102;x<300;x+=14) {
    const f = Math.sin(x*y);
    g.fillStyle = f>0 ? '#ffcf8d39' : '#31191039';
    g.fillRect(x+3*f,y+2*f,10+f,12+3*f);
  }
  g.restore();
  path('#623928','M142 278L158 364L187 413L146 390ZM256 248L242 366L210 417L263 388ZM166 425L146 585H169ZM239 429L254 585H230Z');
  path(flesh,'M181 142Q188 177 172 196Q194 208 234 184Q216 182 218 136Z',ink);
  path(light,'M202 155L211 144L216 181L194 192Z');
  oval('#49271d',198,112,38,42);
  path(flesh,'M169 104Q190 74 218 88Q241 117 212 152Q189 179 174 149Z',ink);
  path('#ae6849','M174 107Q190 85 207 92L190 111L198 111L194 129L183 132L187 143L177 147Z');
  path(light,'M207 117L221 109L214 130L203 129ZM183 150L202 146L190 158Z');
  path(null,'M173 112Q181 103 190 110M202 106Q213 96 221 101M193 115L189 128L197 129M177 115L188 113M205 111L215 107', ink,3);
  path('#993537','M184 141L194 134L205 134L195 141Z',ink,1);
  for(let i=0;i<10;i++) {
    const a = i*.29-1.55, x=198+38*Math.sin(a), y=111-41*Math.cos(a)-9*Math.sin(a);
    oval(i%2?'#a64852':'#d37e81',x,y,10,10,'#703337');
    path(null,`M${x-7} ${y}q6 -12 13 -1q-1 8 -9 5q-1 -7 4 -4`,'#f5b6a0',2);
  }
  oval('#ffe6ab',200,307,68,68,ink,5);
  path('#bd7d45','M172 316Q152 259 198 257Q244 255 229 315L222 320L217 344L198 355L178 344L176 322Z',ink,3);
  path('#edb96f','M171 293Q168 260 203 262L215 268L193 273L191 291ZM181 320L219 318L215 336L187 338Z');
  path('#3d2318','M175 301Q176 294 193 293Q195 315 179 312ZM204 292Q223 288 223 302Q218 317 206 308ZM199 302L193 319L204 317ZM174 313L185 318L182 324ZM217 316L227 310L220 324Z');
  path(null,'M183 331L218 328M190 326V334M197 325V334M204 324V333M211 324V332M190 266L195 274L191 280L197 286',ink);
  path(flesh,'M150 386Q160 372 176 396L202 404Q235 395 236 381Q261 363 251 398Q218 423 199 416Q154 413 150 386Z',ink,3);
  path(null,'M159 391L182 404L200 407L226 399M200 415L204 404M213 410L235 399',ink);
}

function franco(g, w, h) {
  const clay='#aa7762', shade='#704737', white='#fff4e6';
  const {path,oval}=brush(g,w,h,340,400,clay);
  // Keep the dot screen in texture space so its pitch stays constant across the wall.
  path(white,'M204 0H261V49H204ZM273 0H334V49H273ZM204 62H261V174H204ZM273 62H334V174H273ZM0 0H189V222H0Z');
  path(shade,'M0 400V292L37 252L64 240L42 205Q17 207 18 167Q-3 166 14 107L48 90L38 20Q124 -27 148 25L137 85Q224 108 178 166L160 179L155 244L196 276V400Z');
  path(white,'M11 97L45 84L36 25L56 9L48 78L103 74L50 95ZM71 21L119 20L137 29L92 26Z');
  path('#e0b4a1','M62 142L78 118L106 121L126 108L149 129L147 185L161 215L140 260L111 271L76 247L59 199Z');
  path(white,'M74 125L95 116L106 123L127 112L144 141L105 145ZM58 185L97 172L86 207L68 224ZM123 170L151 168L157 199L126 194ZM98 251L146 239L134 257Z');
  path(shade,'M46 151Q90 133 106 157L102 176L90 165L53 180ZM117 155Q142 131 161 151L155 172L140 162L117 173ZM111 166L100 200L90 207L132 202L122 195L112 199ZM75 210Q113 221 138 197L148 216L134 210Q108 241 87 226L92 238L127 234L111 242L82 236Z');
  for(const [x,y] of [[86,165],[135,164]]) {
    oval(white,x,y,11,8);
    oval('#321f1c',x+3,y-1,5,6);
    oval(white,x+5,y-4,2,2);
  }
  path(white,'M0 264L38 247L108 289L147 250L195 269L157 320L136 300L110 319L141 400H112L89 320L39 265ZM78 211Q72 245 101 255L79 248Z');
  path('#d7a48b','M0 311L30 271L64 336L41 310L72 387L9 328L48 383L0 346ZM151 303L185 279L159 390L166 338L144 358Z');
  // Halftone with larger white dots in the highlights.
  const data=g.getImageData(0,0,w,h).data;
  g.fillStyle=clay;
  g.fillRect(0,0,340,400);
  for(let y=1;y<400;y+=3) for(let x=1+(y%2)*1.5;x<340;x+=3) {
    const value=data[4*(Math.floor(y*h/400)*w+Math.floor(x*w/340))];
    const r=Math.max(0,(value-152)*.016+.12*Math.sin(x*y));
    if(r>.18) oval(white,x,y,r,r);
  }
}

function ciccio(g,w,h) {
  const black='#201f24', grey='#868589', white='#e0dedd', dark='#48474c';
  const {path,oval}=brush(g,w,h,600,320,'#cc9d31');
  // Film reel and loose strip on the ochre field
  path(black,'M0 45Q113 177 131 320H91Q75 175 0 100Z');
  for(let i=0;i<17;i++) oval(white,121-i*i*.4,315-i*15,2.6,4);
  oval(black,51,263,76,84);
  oval(white,47,263,74,82,black);
  oval(grey,42,263,67,80,black);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    oval(black,42+43*Math.cos(a),263+53*Math.sin(a),16,19);
    oval('#bfa76b',44+43*Math.cos(a),260+53*Math.sin(a),14,15);
  }
  oval(black,42,263,10,11);
  path(dark,'M133 320L194 260L315 224L440 320Z');
  path(black,'M193 320L173 282L218 250L313 228L354 320Z');
  path(white,'M266 320L311 246L319 277L291 320Z');
  path(white,'M90 68Q125 59 155 -5H332Q380 26 375 38L452 30Q509 104 398 182L302 226Q146 210 90 68Z',dark);
  path(grey,'M90 68Q184 20 452 30Q499 129 319 209Q149 204 90 68');
  path(black,'M149 142Q93 94 171 49Q254 19 333 47Q369 58 361 106Q352 161 309 189L205 180Z');
  path('#b4b3b5','M151 115L176 52L241 39Q283 44 300 109Q330 82 324 128Q323 152 299 160Q287 229 305 252L251 311L212 285Q172 274 166 221Q139 175 151 115Z',black,3);
  path(grey,'M151 128L167 98L211 102L192 131L161 151L161 174L178 183L168 214L188 235L202 273L174 249L154 202ZM218 91L250 83L278 114L253 122L224 110L250 155L226 143ZM299 160Q275 246 215 275L245 290L288 250Z');
  path(white,'M168 84L180 59L224 54L203 90ZM209 118L186 174L211 163L230 150ZM235 133L264 126L279 182L265 205L257 165ZM191 244L222 240L211 265L193 258Z');
  path(black,'M157 103Q182 83 204 103L193 121L166 121L188 114L193 103ZM215 101Q233 75 263 97L271 110L243 95L220 109Z');
  for(const x of [182,240]){
    oval(dark,x,110,17,8);
    oval(white,x,109,11,4);
    oval(black,x-2,109,6,6);
    oval(white,x-3,107,2,2);
  }
  path(null,'M202 119L187 165L196 175L222 159L227 149M212 162L204 166M229 152L256 195M177 173L165 201M304 124Q323 94 311 133L300 147M186 229Q201 242 222 230',dark,3);
  path(black,'M165 203Q170 186 199 178L205 182Q217 175 242 198L250 217L224 206Q185 196 165 213ZM177 213Q207 209 231 217Q209 228 177 213');
  path(null,'M174 217L211 220L225 219M181 200L201 195M131 80L152 63M300 63Q317 45 335 70M318 85Q349 48 349 93',grey,3);
  g.fillStyle=black;
  g.font='italic bold 35px serif';
  g.fillText('Ciccio',462,202,123);
  g.fillText('Ingrassia',417,242,164);
  g.font='bold 18px serif';
  g.fillText('1922 – 2022',458,271);
}

export const MURALS = [
  {
    id:'rosalia', title:'Viva Santa Rosalia', artist:'Igor Scalisi Palminteri', street:'Vicolo dei Benedettini',
    source:'https://streetartcities.com/markers/904a922b-006f-460b-bf88-06631ee571a9',
    photo:'https://streetart.media/9/94ba3086-8a13-4280-bb9c-563a39676e81/2048.jpg',
    building:'w153757676', edge:9, bottom:0.1, top:19.3,
    paint:rosalia, width:512, height:1024,
  },
  {
    id:'franco', title:'Franco Franchi', artist:'Angelo CrazyOne', street:'Vicolo Gallo',
    source:'https://www.mercatoballaro.it/tour-il-faro-di-ballaro/',
    photo:'https://www.mercatoballaro.it/wp-content/uploads/2021/12/murales-franco-franchi-ballaro-foto-vincenzo-russo-terradamare.jpg',
    building:'w1124999167', edge:1, lastEdge:2, start:0, end:0.66, bottom:5.3, top:16,
    paint:franco, width:768, height:896,
  },
  {
    id:'ciccio', title:'Ciccio Ingrassia', artist:'Associazione CalaPanama', street:'Via San Gregorio',
    source:'https://www.balarm.it/news/palermo-celebra-ciccio-ingrassia-al-capo-un-murale-per-i-100-anni-del-grande-attore-132123',
    photo:'https://www.balarm.it/cache/4/2/7/a/9/427a93e8bad92f8542ac2cc61ac741b280fb39ac-murale-ciccio-ingrassia-jpeg-57205-1664965984.jpeg',
    building:'w279883413', edge:14, start:0.26, end:0.54, bottom:0.12, top:3.25,
    paint:ciccio, width:1024, height:512,
  },
];

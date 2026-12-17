// Original canvas interpretations. Photos are reference links only.
const sky = 'https://tg24.sky.it/lifestyle/2021/05/22/viaggio-palermo-murales';
const photos = 'https://static.sky.it/images/skytg24/it/lifestyle/2021/05/22/viaggio-palermo-murales/';
const spasimo = 'Via dello Spasimo';

export const MURALS = [
  {
    id: 'bakitha', title: 'Bakitha', artist: 'Rosk e Loste', street: spasimo,
    source: sky, photo: photos + 'rsz_progetto_pangrel_opera_bakitha_autori_rosk_e_loste_via_dello_spasimo.jpg.transform/gallery-horizontal-desktop/ec6a8d71d73c5fdcd27a24d8e81f7da764c29771/img.jpg',
    building: 'w279884392', edge: 3, width: 512, height: 1024, paint: bakitha,
  },
  {
    id: 'federico', title: 'Federico II bambino', artist: 'Camilla Falsini', street: spasimo,
    source: 'https://streetartcities.com/markers/0ba837cf-7800-4f87-a46a-3edbdf503e03',
    photo: 'https://streetartcities.com/media/c/cbd73069-8afb-4b76-ae98-e9bbd99b7b3d/2048.jpg',
    building: 'w279881935', edge: 10, width: 512, height: 1024, paint: federico,
  },
  {
    // The college's long wall facing the lawn, opposite the church front.
    id: 'sergio', title: 'Sogno di Papa Sergio I', artist: 'Sten & Lex', street: 'Piazza Magione',
    source: sky, photo: photos + '063_ST_StenLex-AR_EGG-PH_Street_Art_Factory-LOW.jpg.transform/gallery-horizontal-desktop/1e34f7cea1dd58dc4e3e99e72f441b6c2f672b1f/img.jpg',
    building: 'r6201052.0', edge: 7, start: .375, end: .625, bottom: .1, top: 7.5,
    width: 768, height: 576, paint: sergio,
  },
];

function brushes(g) {
  const fill = (color, path) => { g.fillStyle = color; g.fill(new Path2D(path)); };
  const line = (color, size, path) => { g.strokeStyle = color; g.lineWidth = size; g.stroke(new Path2D(path)); };
  const oval = (color, x, y, rx, ry = rx, angle = 0) => {
    g.beginPath(); g.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI); g.fillStyle = color; g.fill();
  };
  const gradient = (x1, y1, x2, y2, ...colors) => {
    const grad = g.createLinearGradient(x1, y1, x2, y2);
    colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
    return grad;
  };
  return { fill, line, oval, gradient };
}

function bakitha(g, w, h) {
  g.save(); g.scale(w / 200, h / 418);
  const { fill, line, oval, gradient } = brushes(g);
  const ink = '#241826', gold = '#ffdc0a';
  g.fillStyle = '#462937'; g.fillRect(0, 0, 200, 418);
  // Radial floral filigree inside the yellow halo.
  g.save();
  g.translate(104, 143);
  g.beginPath(); g.arc(0, 0, 138, 0, Math.PI * 2); g.clip();
  g.fillStyle = gold; g.fillRect(-140, -140, 280, 280);
  for (let i = 0; i < 32; i++) {
    g.rotate(Math.PI / 16);
    line(ink, .85, 'M0 -137 Q26 -117 0 -106 Q-26 -117 0 -137 M0 -132 Q14 -117 0 -110 Q-14 -117 0 -132 M0 -106 Q22 -80 0 -58 Q-22 -80 0 -106 M0 -100 Q15 -80 0 -64 Q-15 -80 0 -100');
    oval(ink, 0, -120, 2, 4); oval(ink, 10, -106, 1.8);
    for (let j = 0; j < 6; j++) oval(ink, 0, -72 - 4 * j, 1.25);
  }
  g.restore();
  fill(gradient(10, 206, 176, 258, '#0a648c', '#80ccdf', '#0b3047', '#69b9cd'), 'M0 242L31 151L136 156L178 250L0 291');
  fill(ink, 'M40 262Q18 128 53 70C82 17 164 23 174 91L164 235L111 279');
  fill(gradient(19, 100, 77, 118, '#1388ad', '#c31647', '#f35868', '#ff99a0', '#96132e'), 'M45 224C-1 190 6 26 119 36C47 57 35 161 45 224');
  const face = 'M48 144C57 108 61 86 83 70C109 58 134 77 147 55Q173 69 175 118L183 162Q181 202 162 233Q157 255 139 262C108 272 60 235 50 204Q40 175 48 144';
  fill(gradient(46, 175, 182, 122, '#562834', '#a8583b', '#713229', '#cc804b'), face);
  g.save(); g.clip(new Path2D(face));
  function glow(x, y, a, b, color) {
    g.save(); g.translate(x, y); g.scale(a, b);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, color); grad.addColorStop(1, color.slice(0, 7) + '00');
    oval(grad, 0, 0, 1); g.restore();
  }
  glow(118, 95, 67, 48, '#e89459'); glow(73, 158, 36, 25, '#f08c5bac');
  glow(110, 233, 70, 46, '#311625'); glow(146, 245, 31, 19, '#be6a4c');
  for (const [x, y, size] of [[92, 134, 1], [158, 132, .77]]) {
    g.save(); g.translate(x, y); g.scale(size, 1);
    glow(1, -4, 41, 33, '#291523'); glow(0, 4, 31, 14, '#13131f');
    fill(ink, 'M-31 -20Q-21 -35 22 -26L25 -17Q-13 -27 -31 -20');
    line('#cc8669', 1, 'M-19 -6Q-3 -18 17 -6');
    fill('#b49e94', 'M-20 0Q-4 -11 19 1Q-4 11 -20 0');
    oval('#2d2430', -2, 0, 8, 6); oval('#0b101a', -2, 0, 4.8); oval('#fbf0ce', -5, -2, 1.65);
    fill('#11121e', 'M-27 -5Q-1 -11 19 1Q-3 -6 -20 2');
    line('#662f29', 1.3, 'M-19 6Q-4 14 15 6');
    g.restore();
  }
  glow(135, 157, 14, 33, '#eda268'); glow(133, 186, 29, 14, '#240f20');
  fill(gradient(127, 162, 145, 191, '#93463000', '#cf7043', '#512123'), 'M124 139Q122 164 114 172Q106 182 122 183Q138 193 151 183Q157 179 147 168L140 138');
  glow(140, 174, 12, 7, '#f9b880');
  fill(ink, 'M112 177Q115 184 124 181L135 186Q144 179 151 181Q138 195 124 184Q113 186 112 177');
  fill(gradient(126, 202, 126, 225, '#361528', '#602036', '#b86a74', '#35162c'), 'M90 210Q101 214 121 204L134 206Q146 201 158 208L165 208Q146 240 90 210');
  line('#261427', 3, 'M92 210Q133 217 163 208');
  line('#e6a393', 1.5, 'M116 217Q124 219 138 217');
  g.restore();
  const silk = (y, ...colors) => gradient(87, y, 65, y + 69, ...colors);
  fill(silk(254, '#e34253', '#991332', '#eb4864', '#801337'), 'M0 248C49 225 123 283 171 251Q197 251 200 303V418H0');
  fill(silk(284, '#8d1132', '#e95164', '#b30b3a', '#670d2a'), 'M0 262Q57 268 148 336L0 297');
  fill(silk(321, '#b31138', '#ee6075', '#bf123a'), 'M0 306Q79 319 131 337L149 418H0');
  fill('#770d32aa', 'M0 287Q73 298 127 332Q45 292 0 280M0 393Q31 367 107 388Q40 357 0 368');
  fill(gradient(123, 330, 206, 348, '#570d27', '#d71940', '#fe5366', '#730728', '#e93054'), 'M140 418L120 328Q175 283 134 263Q165 250 200 306V418');
  fill('#68082dcc', 'M136 267Q157 274 162 292Q140 292 117 321Q154 294 170 295Q170 351 141 382Q181 345 176 298L199 311L173 288Q164 269 136 267');
  line('#ff899392', 2, 'M0 262Q68 274 126 321M140 265Q166 266 179 288M0 351Q44 337 101 349');
  g.restore();
}

function federico(g, w, h) {
  g.save(); g.scale(w / 160, h / 336);
  const { fill, line, oval } = brushes(g);
  const red = '#b32840', blue = '#116891', pale = '#a9c6d2', pink = '#d27c9d', yellow = '#f5d356', cream = '#eee9de';
  g.fillStyle = cream; g.fillRect(0, 0, 160, 336);
  fill(blue, 'M0 0H160V6H0'); fill(red, 'M0 6H23Q15 17 21 29T21 53T21 77T21 101L12 142L0 154');
  // Crown, hair and two-tone face
  fill(yellow, 'M67 18L65 5L73 11L79 5L85 11L92 5L90 18');
  [65, 79, 92].forEach(x => oval(pink, x, 5, 2));
  fill(red, 'M57 39Q54 14 85 19Q94 20 98 27Q68 20 64 36Z');
  fill(pale, 'M78 27Q91 27 98 39Q90 52 78 51');
  fill(red, 'M78 27L74 43H81');
  oval(blue, 69, 36, 3.5); oval(blue, 87, 36, 3.5);
  fill(blue, 'M63 51Q77 58 91 51V69H63');
  line(cream, 4, 'M63 63H91');
  fill(pale, 'M48 69H107L94 138H62L55 108L41 120L30 101L34 94L44 96');
  fill(blue, 'M65 68H92L103 106L94 129H58L55 106');
  fill(yellow, 'M46 69H65L55 106'); fill(pink, 'M91 69H109L103 106');
  for (let i = 0; i < 7; i++) {
    const y = 68 + i * 8.7;
    fill([red, yellow, pale, pink, red, pale, yellow][i], 'M78 ' + y + 'l' + (i % 2 ? '-9' : '9') + ' 8.7H78');
  }
  // Staff, rabbit and fruiting branch
  line(blue, 4, 'M32 51V145'); for (let i = 0; i < 8; i++) line(red, 4, 'M32 ' + (60 + 10 * i) + 'v5');
  fill(blue, 'M25 56L32 50L39 56'); oval(pale, 32, 37, 7, 11);
  for (const s of [-1, 1]) {
    oval(pale, 32 + s * 3, 19, 2, 9, s * .12); oval(blue, 32 + s * 3, 34, 1.5);
  }
  fill(red, 'M27 42H37L32 47M109 69L121 102L131 87L136 92L123 120L102 106');
  line('#596677', 1, 'M131 89V19M131 48L117 39M131 59L145 50M131 35L140 25M131 72L119 65');
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? -1 : 1;
    oval(i % 3 ? pink : pale, 131 + s * 11, 31 + 6 * i, 5, 2, -.36 * s);
  }
  oval(red, 131, 24, 4); oval(pale, 138, 128, 10);
  fill(yellow, 'M56 140H78L56 167');
  fill(blue, 'M35 140H56V168L35 184');
  fill(red, 'M35 164L53 180H35');
  // Horse on a boat
  fill(yellow, 'M25 178H114L142 201H24');
  fill(blue, 'M18 197H142L134 279H129L122 242H53L45 284H39L37 221');
  fill(red, 'M60 139H78L104 202H82L75 173H60M104 279L109 246L127 246L112 257L108 279');
  fill(pink, 'M96 140H115V203H102'); fill(blue, 'M115 140H123L115 122'); fill(red, 'M115 140H107L115 122');
  for (let i = 0; i < 3; i++) fill(i % 2 ? red : blue, 'M' + (116 + 8 * i) + ' ' + (168 + i * 3) + 'l7 -6v9');
  fill(pale, 'M16 281H80V311Q33 313 16 281'); fill(red, 'M80 281H142Q128 312 80 311');
  oval(yellow, 80, 297, 5);
  g.restore();
}

function sergio(g, w, h) {
  g.save(); g.scale(w / 320, h / 240);
  const { fill, line, oval } = brushes(g);
  const black = '#1a1d22', paper = '#ede8d8', grey = '#8f9392', red = '#91162a';
  // Leave the college wall visible around the stencil.
  fill(paper, 'M0 240V105L126 94L157 74L216 116L306 105L320 240');
  fill(red, 'M0 235Q11 200 87 163L120 202L205 121Q241 101 320 240Z');
  fill(black, 'M68 124Q48 65 51 1Q128 8 156 84L201 119L178 178L108 194Z');
  fill(paper, 'M141 83L159 74L213 118L175 171L155 111M0 240L83 184L119 215L199 188L269 225L273 240');
  fill(grey, 'M72 152C68 117 122 75 151 107Q167 133 142 167L123 182L104 173L116 209L89 221L83 176Z');
  line(black, 4, 'M70 157Q61 129 100 105Q162 71 156 133L130 180L104 174L116 210M87 219L79 177L62 154Q64 138 85 122L103 154L104 176M3 237L83 182M205 189L268 225L273 240');
  fill(grey, 'M85 187L61 155Q66 142 82 128Q98 147 104 171L111 206L90 216');
  line(black, 3, 'M73 146L84 136M69 151L86 142M69 159L88 149M96 118Q95 128 102 131M108 103Q117 115 125 112M105 122L125 141L116 144M112 156Q124 148 135 157M117 162L129 162M54 76L144 70M59 90L124 83');
  for (let i = 0; i < 12; i++) {
    const x = 19 + 21 * i;
    line(black, 3, 'M' + x + ' 240l-10 -' + Math.min(48, x * .53, (280 - x) * .5));
    line(black, 1.8, 'M' + (147 + i * 3) + ' ' + (87 + 3 * i) + 'l21 10l-9 6l13 13l-17 26');
  }
  fill(black, 'M72 240Q95 205 128 207Q147 177 186 175L225 214L200 240');
  fill(grey, 'M85 240Q113 201 144 221Q175 208 191 240');
  line(paper, 2.5, 'M107 187L130 181L136 200M118 205L114 189M124 202L120 187M143 201L146 183L156 187L149 205M166 190L178 186L194 205M82 231Q107 203 143 216M113 231L125 236L136 230M171 215L185 232M184 217L201 230');
  // Halftone and erosion restricted to painted areas.
  g.globalCompositeOperation = 'source-atop';
  for (let y = 0; y < 240; y += 3) {
    for (let x = 0; x < 320; x += 3) {
      const k = Math.sin(x * 18.41 + y * 3.77) * Math.cos(x * .37 + y);
      oval('#10141caa', x + y % 2, y, .77 + k * .47);
      if (k > .52) oval('#e7d8bfaa', x, y, k * 1.7);
    }
  }
  g.restore();
}

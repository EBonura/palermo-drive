// Original canvas drawings. Reference images stay on the credited sites.
// The end walls are estimates from the junctions and neighbouring balconies.
// Adduma pin: streetartcities.com/cities/palermo/markers/f72dd915-0955-42f9-a987-2b4ee0c96307
function studio(g, w, h, draw) {
  g.save();
  g.scale(w / 200, h / 360);
  const box = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
  const path = (color, data, stroke, size = 1) => {
    const p = new Path2D(data);
    if (color) { g.fillStyle = color; g.fill(p); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = size; g.stroke(p); }
  };
  const grad = (a, b, c) => {
    const ramp = g.createLinearGradient(0, 0, 200, 40);
    [a, b, c].forEach((col, i) => ramp.addColorStop(i / 2, col));
    return ramp;
  };
  g.lineJoin = g.lineCap = 'round';
  box('#f9f2e5', 0, 0, 200, 360);
  g.translate(4, 4);
  g.scale(.96, .978);
  g.beginPath(); g.rect(0, 0, 200, 360); g.clip();
  draw(path, box, grad);
  let seed = 23467;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 8000; i++)
    box(i % 2 ? '#fff4de17' : '#1b101218', rand() * 200, rand() * 360, .35 + rand(), rand() * 3);
  g.restore();
}

function magistrate(g, w, h, closed) {
  studio(g, w, h, (path, box, grad) => {
    const ink = '#1e191f', shadow = '#493637', skin = '#bc9176', light = '#e8c7a2';
    const dark = '#1a2629', mid = '#55685f', mint = '#b6c9b7';
    box(grad('#614c42', '#d9ae8e', '#725647'), 0, 0, 200, 360);
    if (closed) {
      path(ink, 'M0 219 Q34 285 82 287 L145 253 200 201V360H0');
      path(shadow, 'M0 186 Q46 149 110 161 L151 208 187 198 Q145 235 100 270 Q95 300 58 281 L0 240');
      path(grad('#85624f', skin, shadow), 'M0 157 L92 145 144 188 114 230 Q88 216 59 207 Q74 233 91 241 Q70 281 29 239 L0 218');
      path(ink, 'M0 184 Q37 149 75 157 Q125 173 140 223 L118 246 Q98 209 45 198 L20 187 1 191');
      path(shadow, 'M19 160 Q40 142 88 142 L133 154 Q134 197 116 193 L77 168 50 173');
      path(ink, 'M67 157 Q96 157 110 181 Q79 176 67 157 M37 221 Q53 199 90 223 L106 254 Q75 217 37 221');
      path(light, 'M10 164 Q21 153 54 155 L27 167 M7 214 Q42 252 61 242 Q54 263 7 230');
      path(grad(shadow, skin, light), 'M200 203 Q184 213 173 267 Q155 207 116 240 Q97 259 105 264 Q114 244 144 253 Q112 248 98 279 Q95 289 111 281 Q143 261 148 294 L160 360H200', shadow, 3);
      path(null, 'M111 257 Q159 227 174 296 M115 273 Q145 251 155 281 L175 341 M179 258 L184 296', '#ffe2bd', 4);
    } else {
      path(shadow, 'M200 152 V360 H125 Q190 317 179 240 L165 182 M0 180 Q44 206 24 245 Q12 297 72 342 L0 322');
      path(light, 'M18 154 L119 127 Q108 156 141 175 L167 217 Q148 209 125 174 L91 173 Q61 180 35 217');
      path(shadow, 'M56 147 Q100 181 119 153 Q136 151 138 179 L117 170 Q96 196 54 168');
      path(ink, 'M52 165 Q69 157 89 177 Q62 177 52 165 M105 172 Q119 151 132 165');
      path('#887160', 'M8 229 Q32 185 89 179 Q136 170 157 216 L117 226 88 220 36 232');
      path(shadow, 'M12 239 Q42 213 98 226 L142 217 160 243 Q110 222 76 243 Q34 229 12 239');
      path(light, 'M32 254 Q76 269 119 251 Q100 281 32 254 M26 298 Q75 277 130 286 L149 308 96 323 52 311');
      path('#604536', 'M116 225 L183 218 184 229 116 235');
      path('#edd4af', 'M116 224 L180 218 179 224 120 232');
      box('#a3361a', 178, 218, 6, 10);
    }
    for (let i = 0; i < 56; i++) {
      const x = 12 + i * 2.3, y = (closed ? 164 + .004 * (x - 29) ** 2 : 186 + .004 * (x - 88) ** 2) + (i * 17 % 11);
      path(null, `M${x} ${y} q${(x - 68) / 10} 5 ${(x - 68) / 8} ${8 + i % 9}`, i % 4 ? '#edc9a57a' : '#31252a', .6 + i % 3 * .4);
    }
    g.save();
    if (closed) { g.translate(25, -19); g.rotate(.32); }
    else { g.translate(-5, 0); g.rotate(-.035); }
    box('#f7efdf', -80, -90, 370, 232);
    box(grad('#8ba495', mint, '#70897e'), -80, -90, 370, 227);
    path(mid, 'M76 38 Q104 66 80 122 L56 137 78 137 Q103 126 102 72 Q109 103 132 131 L151 137 Q102 81 118 31 L103 59');
    path('#d1deca', 'M69 133 Q91 111 96 73 L94 136');
    for (let i = 0; i < 2; i++) {
      g.save();
      if (i) { g.translate(206, 0); g.scale(-1, 1); }
      path(mid, 'M-4 31 Q29 18 70 38 L89 65 Q72 108 36 105 L5 82');
      path(dark, 'M-1 43 Q56 15 85 63 Q40 37 0 58');
      path(closed ? dark : '#425750', 'M6 59 Q41 36 75 67 Q58 100 20 86');
      path(mint, 'M11 64 Q37 45 67 67 L58 71 Q38 58 11 64');
      if (!closed) {
        path('#dae0c9', 'M16 73 Q40 59 67 75 Q42 85 16 73');
        path(dark, 'M33 67 Q45 64 53 70 C56 85 30 85 33 67');
        box('#f8ffed', 44, 69, 3, 3);
      }
      path(null, closed ? 'M4 68 Q30 81 68 76 M17 81 Q41 97 65 82' : 'M10 75 Q34 55 71 74 M23 84 Q41 94 64 84', dark, 3);
      path(null, 'M0 88 Q24 105 49 103 M23 20 Q61 15 79 43', mid, 1.6);
      g.restore();
    }
    g.restore();
    if (closed) {
      box('#47392d', 162, 4, 34, 25);
      box('#1f4458', 163, 9, 32, 19);
      box('#172832', 177, 9, 2, 19);
    }
  });
}

function rosso(g, w, h) {
  studio(g, w, h, (path, box, grad) => {
    const ink = '#311e24', dark = '#702327', red = '#ae3529', lit = '#fa6944';
    box('#ec4823', 0, 0, 200, 360);
    path(ink, 'M0 360 L22 282 139 231 Q170 236 200 291 V360');
    path('#ff632e', 'M23 262 L143 211 150 241 Q127 279 49 311 L18 308');
    path(grad('#b13026', '#ea5735', dark), 'M-9 67 Q25 -15 128 15 Q168 51 141 112 C194 80 161 181 133 180 L138 232 Q100 267 40 297 L21 267 Q-11 238 -9 220');
    path(ink, 'M-3 94 Q17 34 72 51 L99 34 Q88 67 111 80 L118 123 Q161 98 150 44 Q140 -9 57 12 Q7 21 -3 40');
    path(red, 'M1 66 Q47 10 110 21 Q81 37 46 44 M91 49 Q105 47 111 63');
    path(dark, 'M14 253 Q64 275 104 192 L131 144 Q157 84 158 126 L141 164 147 128 135 141 117 214 133 189 134 224 Q65 283 34 285');
    path(lit, 'M4 101 L76 55 99 91 38 109 28 147 20 114 M41 152 Q68 148 96 119 Q102 163 70 177 M12 225 Q41 241 81 204 Q38 264 12 225 M135 175 L158 141 Q145 178 135 175');
    for (const x of [-24, 46]) {
      g.save(); g.translate(x, 120 - x * .31);
      path(dark, 'M-3 9 Q12 -14 53 -8 L48 0 34 3 Q32 20 -2 24');
      path(ink, 'M0 8 Q23 -16 50 -5 Q30 -7 0 8 M6 16 Q22 -1 35 7 L26 10 Q22 21 16 15');
      path(lit, 'M9 19 L32 12 Q24 21 9 19 M20 9 l2 -1 1 2 -3 1');
      g.restore();
    }
    path(red, 'M39 119 L19 166 32 183 63 155 52 136 48 157 30 166');
    path(ink, 'M18 168 Q31 173 54 156 Q35 192 18 168 M9 207 Q36 199 77 178 Q49 225 9 207');
    path('#ffad80', 'M16 206 L61 187 Q43 212 16 206');
    path(null, 'M26 202 l2 6 M35 199 l3 6 M45 194 l3 6', dark, 1.5);
    path(red, 'M21 220 L50 212 32 228 M8 200 L19 181 26 186');
    path('#19171c', 'M54 360 L156 264 96 338 179 326 196 360');
  });
}

function adduma(g, w, h) {
  studio(g, w, h, (path, box) => {
    const ink = '#191927', white = '#fafafa', gray = '#9497a4', wood = '#965f4c', blue = '#304971';
    box(gray, 0, 0, 200, 360);
    for (const [x, y] of [[35,-32],[136,28],[3,65],[210,104],[18,196],[136,171],[216,260],[54,265],[149,337]]) {
      g.save(); g.translate(x, y);
      path('#5c606f', 'M0 23 L42 0 V178 L0 198Z', ink);
      path('#dedee7', 'M0 23 L-36 2 V177 L0 198Z', ink);
      path(white, 'M0 23 L42 0 5 -21 -36 2Z', ink);
      path(gray, 'M0 19 L35 0 5 -17 -29 2Z M0 9 V-1 L9 -7 17 -2 V8 L8 13Z', ink);
      path(white, 'M0 -1 L9 -7 17 -2 8 3Z', ink);
      for (let k = 0; k < 2; k++) {
        g.scale(-1, 1);
        for (let col = 0; col < 4; col++) for (let row = 0; row < 12; row++) {
          g.save(); g.translate(5 + col * 8, 25 + row * 13 - col * 4.5);
          path(k ? ink : white, 'M0 0 l4 -2 v6 l-4 2Z', ink, .85);
          g.restore();
        }
      }
      g.restore();
    }
    for (const [x, y] of [[142,8],[18,280]]) {
      g.save(); g.translate(x, y);
      path(white, 'M7 23 C-7 11 6 -9 19 4 C32 -8 49 8 35 23 C48 36 25 40 20 33 C10 43 -9 34 7 23Z', ink, 1.7);
      path(null, 'M8 31 l4 -4 M13 32 l4 -4 M19 31 l4 -4', ink);
      g.restore();
    }
    path('#492e2a', 'M25 137 L104 110 171 155 108 194Z', wood, 6);
    path(null, 'M46 161 L102 303 M115 171 L150 278', wood, 6);
    path(null, 'M73 229 L125 206 M80 249 L131 226 M88 269 L137 246 M96 289 L144 266', '#57322b', 3);
    path(blue, 'M103 135 L146 134 133 199 139 233 121 235 113 194 110 168 100 213 88 220 73 183Z', ink);
    path(gray, 'M93 216 Q107 225 93 240 Q119 236 104 211Z M124 233 L138 231 Q145 255 115 251Z', ink);
    path(wood, 'M24 135 L111 180 171 151 172 166 111 197 25 151Z', '#58372c');
    path(white, 'M113 89 Q91 81 92 56 Q92 38 114 41 C138 42 137 70 126 75 L127 90Z M100 100 L75 88 79 51 Q66 39 73 36 L86 44 87 80 107 85Z', ink);
    path(gray, 'M116 83 Q129 65 120 42 Q139 47 128 72 L127 89Z M86 50 L88 80 101 86 102 95 81 85Z');
    path(null, 'M94 56 l3 1 M108 56 l3 1 M101 58 l-2 5 3 0 M102 69 l2 0 M84 44 L68 30', ink, 1.3);
    path('#bf1527', 'M124 81 Q146 86 146 143 Q121 154 102 143 L107 120 92 115 99 100 95 96 97 80 113 88Z', '#811428');
    path(white, 'M94 115 L108 121 Q103 135 69 149 L61 162 Q52 167 56 153 L64 147 Q85 134 94 115Z', ink);
    path(null, 'M58 162 l3 -8 M61 162 l3 -7', ink);
    const glow = g.createRadialGradient(68, 28, 1, 68, 28, 18);
    glow.addColorStop(0, '#fff8b5');
    glow.addColorStop(.28, '#ffd32dcc');
    glow.addColorStop(1, '#ffae1000');
    box(glow, 50, 10, 36, 36);
    path('#fffbd2', 'M68 19 L70 26 77 28 70 30 68 37 66 30 59 28 66 26Z');
    for (const [x, y, a] of [[25,65,.45],[132,261,-.5]]) {
      g.save(); g.translate(x, y); g.rotate(a);
      path(white, 'M0 0 H21 L32 -12 H38 L34 0 47 1 53 -8 56 6 H36 L43 18 34 16 23 7 H3 Q-5 5 0 0Z', ink);
      for (let j = 4; j < 29; j += 3) box(ink, j, 2, 1, 2);
      g.restore();
    }
  });
}

const pair = {
  artist: 'Andrea Buglisi', width: 512, height: 896,
  source: 'https://commons.wikimedia.org/wiki/File:La_porta_dei_Giganti._Andrea_Buglisi..jpg',
  photo: 'https://upload.wikimedia.org/wikipedia/commons/3/34/La_porta_dei_Giganti._Andrea_Buglisi..jpg',
};
export const MURALS = [
  { ...pair, id: 'giganti-falcone', title: 'La porta dei Giganti · Giovanni Falcone', street: 'Via Duca della Verdura',
    building: 'w278800822', edge: 0, bottom: 8, paint: (g, w, h) => magistrate(g, w, h, true) },
  { ...pair, id: 'giganti-borsellino', title: 'La porta dei Giganti · Paolo Borsellino', street: 'Via Sampolo',
    building: 'w278475259', edge: 8, bottom: 9, paint: (g, w, h) => magistrate(g, w, h, false) },
  { id: 'puglisi', title: 'Rosso assoluto · Padre Pino Puglisi', artist: 'Andrea Buglisi', street: 'Via Brancaccio',
    source: 'https://www.comune.palermo.it/novita/brancaccio-nuova-illuminazione-per-il-murale-dedicato-al-beato-padre-pino-puglisi/',
    photo: 'https://www.comune.palermo.it/wp-content/uploads/2026/12/b159fa07-eb46-4644-b42f-04679982ba26.jpg',
    building: 'w80717342', edge: 2, bottom: 2.5, width: 512, height: 896, paint: rosso },
  { id: 'adduma', title: 'Adduma', artist: 'Millo', street: 'Viale Giuseppe Di Vittorio',
    source: 'https://www.sperone167.it/adduma-millo-viale-giuseppe-di-vittorio-2023/',
    photo: 'https://www.sperone167.it/wp-content/uploads/2023/07/millo-streetart-palermo-sperone-1.jpg',
    building: 'w80647409', edge: 13, bottom: .1, width: 512, height: 896, paint: adduma },
];

// Via Michele Utveggio, Brancaccio. High glazing above metal doors, sun-faded
// infill and pale roof sheets. Photo study: https://www.immobiliare.it/annunci/125967289/
import { tools } from './shopfronts.js';

// Workshop clerestories run under the eaves. Fixed-size opaque lights are
// blue-grey so the existing building shader can light them at night.
export function clerestory(g, r, x, y, w, h, n) {
  const { box, frame, ramp } = tools(g);
  frame(x - 3, y - 3, w + 6, h + 6, '#89877d');
  const dx = w / n;
  for (let i = 0; i < n; i++) {
    const left = x + i * dx;
    ramp(left, y, dx, h, r() > .5 ? '#647a89' : '#526478', '#1c2128');
    box(left, y, 2, h, '#373c3a');
    box(left, y + h * .55, dx, 2, '#302f2b');
    box(left + 2, y + 3, dx - 4, 2, '#f0f9ff42');
  }
  ramp(x, y, w, h * .35, '#15161694', '#15161600');
  ramp(x - 2, y + h + 4, w + 4, 15, '#2d221c73', '#2d221c00');
}

export function industrialPainters({ concrete, softNoise, streak, dado, rollShutter }) {
  function column(g, x, w, h) {
    const { box, ramp } = tools(g);
    ramp(x, 0, w, h, '#dadacf', '#aca99d', true);
    box(x + w - 3, 0, 3, h, '#655e54');
    ramp(x + w, 0, 12, h, '#3d322869', '#3d322800', true);
  }
  function apron(g, r, h) {
    const { box, ramp } = tools(g);
    box(0, 256 - h, 256, h, '#8e887c');
    box(0, 256 - h, 256, 3, '#595146');
    ramp(0, 256 - h, 256, h, '#5c493100', '#46382ac2');
    for (let i = 0; i < 24; i++) box(r() * 256, 259 - h + r() * h, 2 + r() * 5, 2, '#e4ddbb57');
  }
  function loadingDoor(g, r, x, y, w, c) {
    const { box, frame, ramp, oval } = tools(g);
    // The door itself sits behind a steel guide on each side.
    frame(x - 5, y - 9, w + 10, 270 - y, '#514d46');
    rollShutter(g, r, x, y, w, 256 - y, c);
    for (const u of [x - 4, x + w]) {
      box(u, y, 2, 256 - y, '#9f9c90');
      for (let v = y + 12; v < 195; v += 28) oval(u, v, 1.4, 1.6, '#292622');
    }
    frame(x - 6, y - 9, w + 12, 10, '#bfc0b7');
    ramp(x, y, w, 30, '#211c1799', '#211c1700');
    // A raised shutter gives a shaded view down the loading aisle.
    // The far opening, rafters and stacked pallets use the existing atlas.
    if (x > 100) {
      box(x,117,w,139,'#1c2024');
      ramp(x+6,122,w-12,100,'#10161e','#454545');
      for(let i=0;i<4;i++){
        const d=i*8;
        box(x+6+d,121+d,w-12-2*d,3,'#5d6060');
        box(x+6+d,121+d,2,108-d,'#585855');
      }
      box(x+41,181,23,35,'#94acb9');
      box(x+43,191,21,25,'#cbd3c8');
      ramp(x,216,w,40,'#3b3936','#999082');
      for(let i=0;i<3;i++){
        const u=x+62+i%2*16,v=203-Math.floor(i/2)*18;
        frame(u,v,16,18,'#a1835c');
        box(u+6,v+1,3,16,'#d3b57b');
      }
      for(const v of [222,227,232])box(x+59,v,39,3,'#73533a');
      box(x,115,w,4,'#848c88');
    }
    // Waist-height inspection lights and rubber seals.
    const n = 3;
    for (let i = 0; x <= 100 && i < n; i++) {
      const u = x + (i + .5) * w / n;
      frame(u - 11, 143, 22, 14, '#343231');
      ramp(u - 9, 145, 18, 10, '#71808a', '#252628');
      box(u - 7, 145, 9, 1, '#e4e3d9');
    }
    for (const u of [x - 6, x + w - 3]) {
      frame(u, 196, 9, 60, '#2d2d2b');
      for (let v = 200; v < 248; v += 16) box(u + 1, v, 7, 8, '#e0ae3d');
    }
  }
  const sheet = (g, r) => {
    const { box, ramp } = tools(g);
    box(0, 0, 256, 256, '#c9cbc8');
    for (let x = 0; x < 256; x += 8) {
      box(x, 0, 2, 256, '#ffffff46');
      box(x + 2, 0, 3, 256, '#282c3031');
    }
    softNoise(g, r, 6, '255,255,250', .2);
    softNoise(g, r, 8, '60,56,50', .26);
    softNoise(g, r, 3, '120,70,40', .3, 2.4);
    ramp(0, 146, 256, 74, '#783c2000', '#7a452967');
    for (const y of [91, 165]) {
      box(0, y, 256, 2, '#241b144f');
      box(0, y + 2, 256, 1, '#fffde79c');
      for (let x = 23; x < 256; x += 32) {
        box(x, y + 6, 3, 3, '#4b4740');
        streak(g, x + 2, y + 7, 15 + r() * 40, 3, .46);
      }
    }
    column(g, 0, 12, 256);
    clerestory(g, r, 23, 22, 222, 46, 7);
    apron(g, r, 38);
    ramp(0, 0, 256, 18, '#15151592', '#201f1f00');
  };
  // Wide steel folding leaves and a maintenance door under a projecting
  // sheet-metal hood. Paired bays keep their separate rolling shutters.
  const single = (g, r) => {
    const { box, frame, oval, line, ramp } = tools(g);
    concrete(g, r, '#dfd7c1');
    for (const x of [0, 242]) column(g, x, 14, 256);
    apron(g, r, 48);
    clerestory(g, r, 32, 16, 192, 32, 8);
    frame(34, 73, 188, 188, '#363736');
    for (let i = 0; i < 4; i++) {
      const x = 40 + i * 44;
      frame(x, 80, 44, 180, i % 2 ? '#456171' : '#536f7a');
      ramp(x + 4, 86, 35, 160, '#a4c0c637', '#18121775');
      frame(x + 5, 113, 34, 31, '#25323b');
      ramp(x + 8, 116, 28, 24, '#8096a0', '#24313a');
      box(x + 8, 118, 26, 2, '#f5f7da88');
      for (let u = 7; u < 40; u += 7) {
        box(x + u, 151, 2, 90, '#20222645');
        box(x + u + 2, 151, 1, 90, '#d6d8ce45');
      }
      for (const y of [100, 156, 229]) frame(x, y, 5, 8, '#433d35');
      for (let k = 0; k < 12; k++) streak(g, x + r() * 42, 256 - r() * 25, 25, 4, .5);
    }
    // The inset leaf stays within a single folding panel.
    frame(131, 163, 37, 93, '#293740');
    frame(134, 166, 31, 88, '#506977');
    box(139, 174, 21, 22, '#273337');
    for (let y = 175; y < 196; y += 5) box(139, y, 21, 2, '#8295a0');
    box(135, 211, 10, 3, '#c6c5b9');
    frame(16, 157, 13, 20, '#f0ead8');
    box(17, 159, 11, 6, '#98462a');
    frame(225, 172, 9, 21, '#4b4d4c');
    for (const y of [178, 186]) oval(229, y, 2, 2, y === 178 ? '#dd5832' : '#83ad5d');
    for (const x of [29, 215]) {
      frame(x, 207, 11, 52, '#36322c');
      for (let y = 212; y < 254; y += 16) box(x + 1, y, 9, 8, '#dfb647');
    }
    ramp(20, 69, 216, 44, '#171310d9', '#17131000');
    for (const x of [29, 222]) line(x, 69, x + 6, 92, '#353438', 4);
    frame(16, 56, 224, 15, '#b88a47');
    box(17, 57, 221, 4, '#ecd48e');
    box(20, 70, 216, 5, '#34302c');
    for (let x = 23; x < 240; x += 16) box(x, 71, 12, 2, '#79746c');
    dado(g, 24, .31);
  };
  const pair = (g, r) => {
    concrete(g, r, '#d4d2cb');
    apron(g, r, 46);
    for (const x of [14, 142]) {
      clerestory(g, r, x, 14, 100, 26, 4);
      loadingDoor(g, r, x, 64, 100, r() < .5 ? '#63766a' : '#928375');
    }
    column(g, 122, 12, 256);
    dado(g, 24, .3);
  };
  return { sheet, single, pair };
}

import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import { SIGN_CATALOG, SPEED_MIN, SPEED_MAX } from './catalog.js';
import { signContour } from './geometry.js';

export const SIGN_ATLAS_WIDTH = 1024;
export const SIGN_ATLAS_HEIGHT = 1024;
// Four 88px rows for all symbol boards and common limits. The 384
// remaining numeric variants keep their original 36px face below them.
const LARGE = 88, SMALL = 42, LARGE_ROWS = 4;
const MAIN_SPEEDS = new Set([20, 30, 40, 50, 60, 70, 90, 100]);
const RED = '#c8121b';
const BLUE = '#07529b';
const WHITE = '#f6f6f2';
const BLACK = '#181a1b';
const YELLOW = '#fad13d';

function polygon(ctx, points, color) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    if (i === 0) ctx.moveTo(...points[i]);
    else ctx.lineTo(...points[i]);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, points, width, color = BLACK) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function dot(ctx, x, y, radius, color = BLACK) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function label(ctx, content, size, x, y, color = BLACK) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px Arial, sans-serif`;
  ctx.fillText(content, x, y);
}

function facePoints(shape, inset) {
  const contour = signContour(shape);
  const centerY = shape === 'triangle' ? 100 / 3 : shape === 'inverted-triangle' ? 200 / 3 : 50;
  return contour.map(([x, y]) => [50 + x * 100 * inset, 100 - centerY + (centerY - (y + 0.5) * 100) * inset]);
}

function arrow(ctx, angle, scale = 1) {
  ctx.save();
  ctx.translate(50, 50);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  polygon(ctx, [[0, -34], [23, -10], [10, -10], [10, 32], [-10, 32], [-10, -10], [-23, -10]], WHITE);
  ctx.restore();
}

function roundabout(ctx) {
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 7;
  for (let i = 0; i < 3; i++) {
    const start = -Math.PI / 2 - i * Math.PI * 2 / 3;
    const end = start - Math.PI * 0.49;
    ctx.beginPath();
    ctx.arc(50, 50, 23, start, end, true);
    ctx.stroke();
    ctx.save();
    ctx.translate(50 + Math.cos(end) * 23, 50 + Math.sin(end) * 23);
    ctx.rotate(end);
    polygon(ctx, [[0, -10], [-9, 5], [9, 5]], WHITE);
    ctx.restore();
  }
}

function bicycle(ctx, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.8;
  for (const x of [25, 74]) {
    ctx.beginPath();
    ctx.arc(x, 58, 13, 0, Math.PI * 2);
    ctx.stroke();
  }
  line(ctx, [[25, 58], [37, 39], [60, 39], [51, 58], [25, 58]], 3.8, color);
  line(ctx, [[51, 58], [36, 36]], 3.8, color);
  line(ctx, [[33, 35], [42, 35]], 3.8, color);
  line(ctx, [[74, 58], [60, 34], [67, 33]], 3.8, color);
}

function pedestrian(ctx) {
  dot(ctx, 51, 46, 3.6);
  line(ctx, [[50, 51], [47, 62], [56, 68], [59, 76]], 4);
  line(ctx, [[47, 62], [44, 71], [39, 76]], 4);
  line(ctx, [[43, 61], [47, 54], [55, 59], [60, 58]], 3);
  for (const [x, endX] of [[35, 29], [43, 40], [51, 51], [59, 62], [67, 73]]) {
    line(ctx, [[x, 78], [endX, 83]], 2.7);
  }
}

function roadWorker(ctx) {
  dot(ctx, 55, 47, 4);
  line(ctx, [[53, 53], [46, 62], [46, 71], [42, 79]], 5);
  line(ctx, [[47, 66], [53, 71], [55, 79]], 4.5);
  line(ctx, [[51, 55], [57, 59], [63, 61]], 3.5);
  line(ctx, [[54, 57], [62, 76]], 2.2);
  polygon(ctx, [[53, 80], [62, 75], [68, 80]], BLACK);
  polygon(ctx, [[27, 81], [33, 74], [40, 73], [44, 81]], BLACK);
}

function bus(ctx) {
  ctx.fillStyle = BLACK;
  ctx.beginPath();
  ctx.roundRect(25, 18, 50, 36, 5);
  ctx.fill();
  ctx.fillStyle = WHITE;
  ctx.fillRect(31, 24, 38, 15);
  dot(ctx, 34, 47, 3, WHITE);
  dot(ctx, 66, 47, 3, WHITE);
  ctx.fillStyle = BLACK;
  ctx.fillRect(28, 51, 8, 6);
  ctx.fillRect(64, 51, 8, 6);
}

function wheelchair(ctx) {
  dot(ctx, 48, 57, 3.7, WHITE);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(45, 74, 9.5, 0.15, Math.PI * 1.53);
  ctx.stroke();
  line(ctx, [[48, 63], [49, 72], [59, 72], [64, 81]], 3.8, WHITE);
  line(ctx, [[49, 67], [57, 67]], 3, WHITE);
}

function faceBackground(sign) {
  if (sign.category === 'warning' || sign.graphic === 'give-way' || sign.graphic === 'stop') return RED;
  if (sign.category === 'supplementary' || sign.category === 'priority' ||
      sign.graphic.startsWith('end-speed-limit') || sign.graphic === 'accessible-parking') return WHITE;
  if (sign.category === 'prohibition') return RED;
  return BLUE;
}

function drawSignGraphic(ctx, sign) {
  const { graphic } = sign;
  if (graphic === 'stop') {
    polygon(ctx, facePoints('octagon', 0.94), WHITE);
    polygon(ctx, facePoints('octagon', 0.83), RED);
    // Slightly condensed capitals, like the octagonal Italian stop face.
    ctx.save(); ctx.translate(50, 51); ctx.scale(.77, 1);
    label(ctx, 'STOP', 32, 0, 0, WHITE); ctx.restore();
  } else if (graphic === 'give-way') {
    polygon(ctx, facePoints(sign.shape, 0.93), WHITE);
    polygon(ctx, facePoints(sign.shape, 0.84), RED);
    polygon(ctx, facePoints(sign.shape, 0.61), WHITE);
  } else if (graphic === 'priority-road' || graphic === 'end-priority-road') {
    polygon(ctx, facePoints('diamond', 0.94), BLACK);
    polygon(ctx, facePoints('diamond', 0.9), WHITE);
    polygon(ctx, facePoints('diamond', 0.63), YELLOW);
    if (graphic === 'end-priority-road') line(ctx, [[28, 73], [73, 28]], 6.5);
  } else if (graphic === 'no-entry') {
    dot(ctx, 50, 50, 47, WHITE);
    dot(ctx, 50, 50, 44, RED);
    ctx.fillStyle = WHITE;
    ctx.fillRect(17, 43, 66, 14);
  } else if (graphic === 'no-parking' || graphic === 'no-stopping') {
    dot(ctx, 50, 50, 38, BLUE);
    line(ctx, [[23, 77], [77, 23]], 10, RED);
    if (graphic === 'no-stopping') line(ctx, [[23, 23], [77, 77]], 10, RED);
  } else if (graphic === 'no-vehicles' || graphic === 'no-overtaking' || graphic.startsWith('speed-limit:')) {
    dot(ctx, 50, 50, 39, WHITE);
    if (graphic.startsWith('speed-limit:')) label(ctx, sign.value, sign.value >= 100 ? 32 : 41, 50, 52);
    if (graphic === 'no-overtaking') {
      for (const [x, color] of [[22, RED], [53, BLACK]]) {
        polygon(ctx, [[x, 63], [x, 44], [x + 5, 34], [x + 21, 34], [x + 26, 44], [x + 26, 63],
          [x + 19, 63], [x + 19, 59], [x + 7, 59], [x + 7, 63]], color);
        line(ctx, [[x + 6, 43], [x + 20, 43]], 3, WHITE);
      }
    }
  } else if (graphic.startsWith('end-speed-limit:')) {
    label(ctx, sign.value, sign.value >= 100 ? 34 : 43, 50, 52, '#676b6c');
    line(ctx, [[17, 83], [83, 17]], 10, BLACK);
  } else if (sign.category === 'mandatory') {
    dot(ctx, 50, 50, 47, WHITE);
    dot(ctx, 50, 50, 43, BLUE);
    if (graphic === 'roundabout') roundabout(ctx);
    else if (graphic === 'cycleway') bicycle(ctx, WHITE);
    else arrow(ctx, ({
      'mandatory-left': -Math.PI / 2, 'mandatory-right': Math.PI / 2, 'mandatory-straight': 0,
      'keep-left': -Math.PI * 0.75, 'keep-right': Math.PI * 0.75,
    })[graphic], 0.9);
  } else if (sign.category === 'warning') {
    polygon(ctx, facePoints(sign.shape, 0.94), WHITE);
    polygon(ctx, facePoints(sign.shape, 0.86), RED);
    polygon(ctx, facePoints(sign.shape, 0.68), graphic === 'roadworks' ? YELLOW : WHITE);
    if (graphic === 'crossing') pedestrian(ctx);
    if (graphic === 'roadworks') roadWorker(ctx);
    if (graphic === 'general-danger') {
      polygon(ctx, [[45, 42], [55, 42], [53, 66], [47, 66]], BLACK);
      dot(ctx, 50, 75, 4);
    }
    if (graphic === 'speed-bump') {
      ctx.beginPath();
      ctx.moveTo(29, 73);
      ctx.bezierCurveTo(41, 73, 42, 57, 50, 57);
      ctx.bezierCurveTo(58, 57, 59, 73, 71, 73);
      ctx.lineWidth = 5;
      ctx.strokeStyle = BLACK;
      ctx.stroke();
    }
    if (graphic.startsWith('narrowing')) {
      line(ctx, graphic === 'narrowing-right' ? [[37, 79], [37, 49]] : [[36, 79], [36, 68], [43, 57], [43, 48]], 5);
      line(ctx, graphic === 'narrowing-left' ? [[63, 79], [63, 49]] : [[64, 79], [64, 68], [57, 57], [57, 48]], 5);
    }
  } else if (sign.category === 'supplementary') {
    ctx.strokeStyle = BLACK;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 6, 92, 88);
    if (graphic === 'panel-all-day') label(ctx, '0 – 24', 35, 50, 51);
    else {
      label(ctx, 'eccetto', 19, 50, 25);
      ctx.translate(10, 15);
      ctx.scale(0.8, 0.9);
      bicycle(ctx, BLACK);
    }
  } else if (graphic === 'one-way' || graphic === 'one-way-left') {
    ctx.save();
    if (graphic === 'one-way-left') {
      ctx.translate(100, 0);
      ctx.scale(-1, 1);
    }
    polygon(ctx, [[12, 39], [62, 39], [62, 18], [89, 50], [62, 82], [62, 61], [12, 61]], WHITE);
    ctx.restore();
    label(ctx, 'SENSO UNICO', 7, graphic === 'one-way-left' ? 60 : 40, 51, BLUE);
  } else if (graphic === 'one-way-front') {
    arrow(ctx, 0);
  } else if (graphic === 'dead-end') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(43, 36, 14, 46);
    ctx.fillStyle = RED;
    ctx.fillRect(24, 21, 52, 16);
  } else if (graphic === 'crossing-location') {
    polygon(ctx, [[50, 14], [91, 87], [9, 87]], WHITE);
    pedestrian(ctx);
  } else if (graphic === 'parking') {
    label(ctx, 'P', 75, 50, 55, WHITE);
  } else if (graphic === 'accessible-parking') {
    dot(ctx, 50, 28, 24, RED);
    dot(ctx, 50, 28, 19, BLUE);
    line(ctx, [[35, 43], [65, 13]], 5, RED);
    ctx.fillStyle = BLUE;
    ctx.fillRect(17, 55, 66, 34);
    wheelchair(ctx);
  } else {
    ctx.fillStyle = WHITE;
    ctx.fillRect(10, 7, 80, 57);
    if (graphic === 'bus-stop') bus(ctx);
    else label(ctx, 'TAXI', 27, 50, 36);
  }
}

/** The opaque cell backgrounds extend into the gutters so near-edge UVs stay on the same board. */
export function createSignAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_ATLAS_WIDTH;
  canvas.height = SIGN_ATLAS_HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  const regions = new Map();
  const graphics = [{ graphic: '__back' }, { graphic: '__post' }], numbers = [];
  for (const sign of SIGN_CATALOG) {
    if (sign.graphic === 'speed-limit' || sign.graphic === 'end-speed-limit') {
      for (let value = SPEED_MIN; value <= SPEED_MAX; value++) {
        const list = sign.graphic === 'speed-limit' && MAIN_SPEEDS.has(value) ? graphics : numbers;
        list.push({ ...sign, graphic: `${sign.graphic}:${value}`, value });
      }
    } else {
      graphics.push(sign);
    }
  }
  const lower = LARGE_ROWS * LARGE;
  if (graphics.length > Math.floor(canvas.width / LARGE) * LARGE_ROWS ||
      numbers.length > Math.floor(canvas.width / SMALL) * Math.floor((canvas.height - lower)/SMALL))
    throw new RangeError('Sign atlas capacity exceeded');

  // Painted again only after a lost context: the canvas goes once the atlas is on the GPU.
  const paint = () => {
  // Gradients are defined in the original 100 unit artwork space.
  const wash = ctx.createLinearGradient(0, 0, 18, 100);
  wash.addColorStop(0, 'rgba(255, 243, 217, .14)');
  wash.addColorStop(.6, 'rgba(255, 248, 226, 0)');
  wash.addColorStop(1, 'rgba(72, 45, 28, .11)');
  const zinc = ctx.createLinearGradient(0, 0, 0, 100);
  zinc.addColorStop(0, '#969fa4'); zinc.addColorStop(.32, '#788388');
  zinc.addColorStop(.85, '#9d9f97'); zinc.addColorStop(1, '#756f65');
  for (const list of [graphics, numbers]) for (const [index, sign] of list.entries()) {
    const large = list === graphics, cell = large ? LARGE : SMALL;
    const columns = Math.floor(canvas.width / cell);
    const cellX = index % columns * cell;
    const cellY = (large ? 0 : lower) + Math.floor(index / columns) * cell;
    const gutter = large ? 6 : 3, size = cell - 2 * gutter;
    const x = cellX + gutter, y = cellY + gutter;
    const back = sign.graphic === '__back', post = sign.graphic === '__post';
    ctx.fillStyle = back || post ? '#80898e' : faceBackground(sign);
    ctx.fillRect(cellX, cellY, cell, cell);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (back || post) {
      ctx.fillStyle = zinc; ctx.fillRect(-6, -6, 112, 112);
      // Rolled zinc, ageing streaks, clamps, bolt heads and a faded service label.
      for (let n = 0; n < 94; n++) {
        ctx.fillStyle = n % 2 ? 'rgba(44, 38, 24, .11)' : 'rgba(255, 255, 255, .15)';
        ctx.fillRect((n * 17) % 99, (n * 43) % 96, .45 + n % 3 * .31, 2 + (n * 31) % 13);
      }
      if (back) {
        for (const y of [36, 64]) {
          ctx.fillStyle = '#495254'; ctx.fillRect(32, y - 2, 36, 6);
          ctx.fillStyle = '#b1b9bb'; ctx.fillRect(32, y - 3, 36, 4);
          for (const bx of [39, 61]) {
            dot(ctx, bx, y, 2.4, '#444f50');
            dot(ctx, bx, y - 1, 1.5, '#e3ddd3');
          }
        }
        ctx.fillStyle = '#cbc9ac'; ctx.fillRect(27, 45, 13, 9);
        ctx.fillStyle = '#677174'; ctx.fillRect(29, 47, 9, 2); ctx.fillRect(29, 51, 6, 1);
      } else {
        for (const y of [3, 18, 90, 98]) {
          ctx.fillStyle = '#566065'; ctx.fillRect(0, y, 100, 1.2);
          ctx.fillStyle = '#c6c7bc'; ctx.fillRect(0, y + 1, 100, .7);
        }
      }
    } else {
      drawSignGraphic(ctx, sign);
      if (large) {
        ctx.fillStyle = wash; ctx.fillRect(-5, -5, 110, 110);
        // Fine scuffs confined to the outer perimeter preserve small letters.
        for (let j = 0; j < 14; j++) {
          ctx.fillStyle = 'rgba(63, 45, 32, .16)';
          ctx.fillRect((index * 13 + j * 37) % 96, 93 + (j * 3) % 7, .7 + j % 3, .8);
        }
      }
    }
    ctx.restore();
    regions.set(sign.graphic, { x, y, width: size, height: size,
      atlasWidth: canvas.width, atlasHeight: canvas.height, back: regions.get('__back') });
  }
  };
  paint();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.name = 'traffic signs';
  freeCanvas(texture, paint, false);
  return { texture, regions };
}

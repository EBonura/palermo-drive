// Builds opt-in rider cells with the existing pedestrian rasterizer. This does
// not add cells to the resident pedestrian atlas or change the crowd layout.
import { Cell, CELL_U } from './raster.js';
import { drawCharacter } from './model.js';
import { resolveRiderRasterPose } from './rider-pose.js';

export function renderRiderAtlas(person, anchors, { scale = 2, unitsPerMetre = 12, helmetColor = '#30343a' } = {}) {
  if (!Number.isInteger(scale) || scale < 1 || scale > 3 || person?.pair || person?.dog || person?.chair || person?.stroller) {
    throw new TypeError('Expected a single pedestrian and a scale from 1 to 3');
  }
  const pose = resolveRiderRasterPose(person, anchors, { unitsPerMetre });
  const appearance = { ...person, hat: { type: 'helmet', col: helmetColor } };
  const cell = new Cell(scale, 0), width = cell.W * 3, height = cell.H;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const view = new Uint8ClampedArray(cell.W * cell.H * 4);
  // Match the existing driver atlas order: front, left, back.
  [0, 2, 1].forEach((direction, index) => {
    cell.reset(direction); drawCharacter(cell, appearance, 0, pose); cell.finish(view);
    for (let y = 0; y < height; y++) {
      pixels.set(view.subarray(y * cell.W * 4, (y + 1) * cell.W * 4), (y * width + index * cell.W) * 4);
    }
  });
  return { pixels, width, height, cellWidth: cell.W, hipY: (CELL_U.h - CELL_U.ground - pose.hipY) * scale, pose };
}

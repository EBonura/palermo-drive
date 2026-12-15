// Phone portraits are the same top-centred 27px crop of each idle sprite.
// Keep a half pixel on either side for even-sized cells. The sheet width
// is a multiple of 27 so scaling to a 44px phone icon stays integral.
export const FACE_PX = 27, FACE_TOP = 7, FACE_WIDTH = 28, FACE_COLS = 27;
export function portraitStyle(cast, ped, style) {
  let i = typeof ped === 'number' ? ped : cast.findIndex(v => v.id === ped);
  if (!cast[i]) i = cast.findIndex(v => v.id === 'suit');
  const width = FACE_COLS * FACE_WIDTH, rows = Math.ceil(cast.length / FACE_COLS);
  const left = (i % FACE_COLS) * FACE_WIDTH + (FACE_WIDTH - FACE_PX) / 2;
  // CSS positions are relative to the difference between box and image sizes.
  style.backgroundSize = (100 * width / FACE_PX) + '% ' + (100 * rows) + '%';
  style.backgroundPosition = (100 * left / (width - FACE_PX)) + '% ' + (100 * Math.floor(i / FACE_COLS) / Math.max(1, rows - 1)) + '%';
}

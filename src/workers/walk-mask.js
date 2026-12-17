// One 62.5 m pedestrian mask. The page and the pool run exactly the same
// four passes. The canvas is private to each JS realm, allocated on demand.
export const BC = 125, CPM = 2;
const PASS_COL = ['#00ff00', '#ff0000', '#0000ff'];
let tg;
export function walkMask({x0, z0, list, border}) {
  if (!tg) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = BC;
    tg = canvas.getContext('2d', { willReadFrequently: true });
  }
  let curPass = 0;
  const drawItem = it => {
    tg.beginPath();
    if (it.line) {
      if (it.erase) tg.globalCompositeOperation = 'destination-out';
      const p = it.line; tg.lineWidth = it.w; tg.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) tg.lineTo(p[i], p[i + 1]); tg.stroke();
      if (it.erase) tg.globalCompositeOperation = 'source-over';
    }
    else { for (const ring of it.rings) { tg.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) tg.lineTo(ring[i], ring[i + 1]); tg.closePath(); } tg.fill('evenodd'); if (curPass === 3) tg.stroke(); }
  };
  tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, BC, BC);
  tg.setTransform(CPM, 0, 0, CPM, -x0 * CPM, -z0 * CPM); tg.lineJoin = 'round'; tg.lineCap = 'round';
  for (let pass = 0; pass < 4; pass++) {
    curPass = pass;
    if (pass === 3) { tg.globalCompositeOperation = 'destination-out'; tg.strokeStyle = '#000'; tg.lineWidth = 0.9; tg.fillStyle = '#000'; }
    else { tg.fillStyle = PASS_COL[pass]; tg.strokeStyle = PASS_COL[pass]; }
    for (let q = 0; q < list.length; q++) if (list[q].g === pass) drawItem(list[q]);
    if (pass === 3) for (const it of border) drawItem(it);
  }
  const d = tg.getImageData(0, 0, BC, BC).data, m = new Uint8Array(BC * BC);
  for (let i = 0, j = 3; i < m.length; i++, j += 4) {
    if (d[j] < 128) continue;
    const r = d[j - 3], g = d[j - 2], b = d[j - 1];
    m[i] = r >= g && r >= b ? 1 : b > g ? 3 : 2;
  }
  return m;
}

export function walkMaskTask(job) {
  const value = walkMask(job);
  return { value, transfer: [value.buffer] };
}

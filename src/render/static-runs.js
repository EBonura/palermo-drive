// Second level over the immutable part boxes. Keep index order (including
// equal-depth surfaces), and test the entire group before individual parts.
const groups = new WeakMap();
const STEP = 8;
export function groupBounds(boxes) {
  let out = groups.get(boxes);
  if (out) return out;
  out = new Float32Array(6 * Math.ceil(boxes.length / (6 * STEP)));
  for (let q=0, p=0; q<boxes.length; q+=6*STEP,p+=6) {
    out.set(boxes.subarray(q,q+6),p);
    for (let i=q+6; i<Math.min(q+6*STEP, boxes.length); i+=6) {
      for (let k=0; k<6; k++) {
        out[p+k] = k===0 || k===1 || k===5 ? Math.min(out[p+k],boxes[i+k]) : Math.max(out[p+k],boxes[i+k]);
      }
    }
  }
  groups.set(boxes,out);
  return out;
}

// One submission for disjoint ranges of the same static index buffer.
// Retain plain 16-bit draws. Multi-draw lost terrain on older iOS and
// cost more frame time on the Guardione replay despite fewer submissions.
export function staticDrawer(gl, draw, enabled) {
  let ext;
  function reset() { ext = enabled ? gl.getExtension('WEBGL_multi_draw') : null; }
  reset();
  function submit(mode,type,bytes,r) {
    if (ext && bytes===4 && r.n>=3) {
      const offsets = r.byteOffsets || (r.byteOffsets = new Int32Array(r.firsts.length));
      for (let i=0; i<r.n; i++) offsets[i]=r.firsts[i]*4;
      ext.multiDrawElementsWEBGL(mode,r.counts,0,type,offsets,0,r.n);
      return 1;
    } else {
      for (let i=0; i<r.n; i++) draw(mode,r.counts[i],type,r.firsts[i]*bytes);
      return r.n;
    }
  }
  return {reset,submit};
}

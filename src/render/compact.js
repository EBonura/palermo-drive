// Raw byte attributes are converted back to their original floating-point
// values by vertexAttribPointer. Interpolated cut edges and negative or
// fractional material codes keep their floats.
export function compactIds(values) {
  for (let i = 0; i < values.length; i++) {
    const n = values[i];
    if (n !== (n & 255)) return values;
  }
  return new Uint8Array(values);
}

// Preserve overbright tints and non-unit custom vectors. Returning floats
// signals to the caller that this attribute must not be normalized.
export function compactUnit16(values, signed) {
  const max = signed ? 32767 : 65535, min = signed ? -1 : 0;
  const out = signed ? new Int16Array(values.length) : new Uint16Array(values.length);
  for (let i=0;i<values.length;i++) {
    const v=values[i];
    if (!(v>=min && v<=1)) return values;
    out[i]=Math.round(v*max);
  }
  return out;
}

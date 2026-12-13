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

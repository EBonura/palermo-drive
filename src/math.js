export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(min, max, value) {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
}

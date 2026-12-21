// Two existing point lights stand in for the closest street bulbs. Keep
// the world coordinates, not indices: streaming can reorder the bulb buffer.
export function streetLightPair(lights) {
  const slots = lights.map(light => ({ light, x: 0, y: 0, z: 0, target: 0, gain: 0 }));
  const matches = (p, a, i) => i >= 0 && p.x === a[i] && p.y === a[i + 1] - 0.4 && p.z === a[i + 2];

  function assign(p, a, i, car) {
    if (i < 0) { p.target = 0; return; }
    p.x = a[i]; p.y = a[i + 1] - 0.4; p.z = a[i + 2];
    const distance = Math.hypot(p.x - car.x, p.z - car.z);
    const t = Math.max(0, Math.min(1, (distance - 28) / 24));
    p.target = 1 - t * t * (3 - 2 * t);
  }

  function select(lamps, car) {
    const a = lamps?.pos;
    let first = -1, second = -1, d0 = Infinity, d1 = Infinity;
    if (car && a) for (let i = 0; i < lamps.n * 3; i += 3) {
      const dx = a[i] - car.x, dz = a[i + 2] - car.z;
      let d = dx * dx + dz * dz;
      if (d >= 52 * 52) continue;
      // A challenger must be a little nearer to displace a current bulb.
      // This keeps a slow turn near a tie from flickering between fixtures.
      if (matches(slots[0], a, i) || matches(slots[1], a, i)) d *= 0.9;
      if (d < d0) { second = first; d1 = d0; first = i; d0 = d; }
      else if (d < d1) { second = i; d1 = d; }
    }
    // Swapping distance ranks should not even change brightness.
    const swap = matches(slots[1], a, first) || matches(slots[0], a, second);
    assign(slots[0], a, swap ? second : first, car);
    assign(slots[1], a, swap ? first : second, car);
  }

  function update(dt, amount) {
    const step = Math.min(1, dt * 4);
    let switching = false;
    for (const p of slots) {
      const light = p.light, pos = light.position;
      const move = p.target > 0 && (pos.x !== p.x || pos.y !== p.y || pos.z !== p.z);
      if (move && light.intensity === 0) {
        pos.set(p.x, p.y, p.z);
        p.gain = 0;
      } else if (move) {
        // Hand off a double pole one bulb at a time. A lit point must
        // never travel between fixtures, even when a frame is dropped.
        if (!switching) p.gain = Math.max(0, p.gain - step);
        switching = true;
      }
      if (!move || light.intensity === 0) {
        p.gain += Math.max(-step, Math.min(step, p.target - p.gain));
      }
      light.intensity = 55 * amount * p.gain;
    }
  }

  return { select, update };
}

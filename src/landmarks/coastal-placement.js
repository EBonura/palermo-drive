import * as THREE from 'three';
import { bx, frame, mul, PI, panel, prism, RNG, tr } from '../lmc-kit.js';
import { bearingFrame } from './shoreline.js';

export function insideOutline(points, x, z) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, zi] = points[i], [xj, zj] = points[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function frontage(profile, { base, outline, terrain, emitParts }) {
  const { walls, excluded, roof, terrace } = profile;
  const rng = RNG(walls.seed);
  const [tx, tz, blankRadius] = excluded;
  for (let i = 0; i < outline.length; i++) {
    const [ax, az] = outline[i], [bx0, bz] = outline[(i + 1) % outline.length];
    const dx = bx0 - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (length < walls.minimumEdge) continue;
    let nx = dz / length, nz = -dx / length;
    const mx = (ax + bx0) / 2, mz = (az + bz) / 2;
    if (insideOutline(outline, mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
    const count = Math.max(1, Math.round(length / walls.bayWidth));
    for (let k = 0; k < count; k++) {
      const start = k / count, end = (k + 1) / count, width = length / count;
      const x = ax + dx * (start + end) / 2, z = az + dz * (start + end) / 2;
      const tint = walls.palette[Math.floor(rng() * walls.palette.length)];
      const distance = Math.hypot(x - tx, z - tz), visible = distance >= blankRadius;
      if (visible) panel(walls.material, width, walls.height, {
        M: frame(x + nx * walls.wallOffset, base, z + nz * walls.wallOffset, nx, nz),
        uvk: [width / walls.uvWidth, 1], c: tint, noao: false,
      });
      if (visible && nx * terrace.direction[0] + nz * terrace.direction[1] > terrace.direction[2] && distance < terrace.maxDistance) {
        const [ux, uz] = [x + nx * terrace.canopyOffset, z + nz * terrace.canopyOffset];
        const [back, along] = terrace.planterOffset;
        const [px, pz] = [x + nx * back + (dx / length) * along, z + nz * back + (dz / length) * along];
        const uy = terrain(ux, uz) + terrace.lift;
        emitParts(terrace.canopy.map(item => ({ ...item, at: [ux + item.at[0], uy + item.at[1], uz + item.at[2]] })));
        emitParts(terrace.planter.map(item => ({ ...item, at: [px + item.at[0], terrain(px, pz) + item.at[1], pz + item.at[2]] })));
      }
      if (rng() < roof.chance && visible) {
        const rx = x - nx * roof.setback, rz = z - nz * roof.setback;
        const room = frame(rx, base + walls.height + roof.lift, rz, nx, nz);
        if (insideOutline(outline, rx, rz)) emitParts(roof.parts.map(item => item.tint ? item : { ...item, tint }), room);
      }
    }
  }
}

function boat(profile, x, y, z, yaw, length, colors, hasCabin) {
  const width = length * profile.halfWidth, half = length / 2;
  const outline = ([widthRatio, sternRatio, bowRatio, bowLength]) => {
    const w = width * widthRatio, l0 = -half * sternRatio, l1 = half * bowRatio, bow = length * bowLength;
    const [stern, first, second, bowSide, shoulder] = profile.plan;
    return [[-w * stern, l0], [-w, l0 + (l1 - l0) * first], [-w, l0 + (l1 - l0) * second],
      [-w * bowSide, l1 - bow * shoulder], [0, l1], [w * bowSide, l1 - bow * shoulder],
      [w, l0 + (l1 - l0) * second], [w, l0 + (l1 - l0) * first], [w * stern, l0]];
  };
  const matrix = mul(tr(x, y, z), new THREE.Matrix4().makeRotationY(yaw));
  for (const [index, section] of profile.sections.entries()) {
    const [bottom, top] = section.vertical;
    const tint = section.tint ?? colors[index];
    prism(profile.material, outline(section.plan), bottom, top, { M: matrix, c: tint, noao: true });
  }
  for (const { bounds: [left, right, bottom, top, near, far], tint } of hasCabin ? [profile.stem, ...profile.cabin] : [profile.stem]) {
    bx(profile.material, matrix, left, right, bottom, top, half * near, half * far, { c: tint ?? colors[2], noao: true });
  }
}

function boats(profile, terrain) {
  const rng = RNG(profile.seed), { dry, moorings, anchor } = profile;
  const pick = () => profile.palette[(rng() * profile.palette.length) | 0];
  const length = ([minimum, delta]) => minimum + rng() * delta;
  const turn = ([bearing, jitter]) => bearing + (rng() - 0.5) * jitter;
  for (let row = 0; row < dry.rows; row++) for (let i = 0; i < dry.count; i++) {
    const x = dry.origin[0] + row * dry.rowOffset[0] + (rng() - 0.5) * dry.jitter;
    const z = dry.origin[1] - i * dry.spacing + row * dry.rowOffset[1], y = terrain(x, z);
    if (y < dry.minimumGround) continue;
    boat(profile.boat, x, y + dry.lift, z, turn(dry.yaw), length(dry.length), pick(), false);
  }
  const [dx, dz, nx, nz] = moorings.vectors, [mx, mz] = moorings.origin;
  for (let s = moorings.start; s < moorings.limit; s += length(moorings.spacing)) {
    const rows = rng() < moorings.singleRowChance ? 1 : 2;
    for (let row = 0; row < rows; row++) {
      const off = moorings.offset + row * moorings.rowSpacing + (rng() - 0.5) * moorings.jitter;
      const x = mx + dx * s + nx * off, z = mz + dz * s + nz * off;
      boat(profile.boat, x, moorings.water, z, turn([Math.atan2(nx, nz), moorings.yawJitter]), length(moorings.length), pick(), rng() < moorings.cabinChance);
    }
  }
  for (let i = 0; i < anchor.count; i++) {
    boat(profile.boat, length(anchor.x), anchor.water, length(anchor.z), rng() * 2 * PI, length(anchor.length), pick(), rng() < anchor.cabinChance);
  }
}

function furnishings(profile, terrain, emitParts, lampParts) {
  const [x0, z0] = profile.origin, [dx, dz, nx, nz] = profile.vectors;
  for (let distance = profile.start, i = 0; distance < profile.limit; distance += profile.spacing, i++) {
    const x = x0 + dx * distance - nx * profile.setback, z = z0 + dz * distance - nz * profile.setback;
    const y = terrain(x, z);
    if (i % 2 === 0) {
      const angle = Math.atan2(-nx, -nz);
      emitParts(lampParts, bearingFrame(x, y, z, angle));
    } else emitParts(profile.planter.map(item => ({ ...item, at: [x + item.at[0], y + item.at[1], z + item.at[2]] })));
  }
}

export function emitCoastalGroup(group, data, context) {
  if (group === 'perimeter-bays') frontage(data, context);
  else if (group === 'boat-field') boats(data, context.terrain);
  else furnishings(data, context.terrain, context.emitParts, context.lampParts());
}

export function coastalMaterialKeys(group, data) {
  if (group === 'boat-field') return [data.boat.material];
  const items = group === 'perimeter-bays' ? [data.walls, ...data.roof.parts, ...data.terrace.canopy, ...data.terrace.planter]
    : [{ material: 'flat' }, ...data.planter];
  return [...new Set(items.map(item => item.material))];
}

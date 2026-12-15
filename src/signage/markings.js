// Procedural road marking foundation. It creates deterministic, tile-sized vertex batches;
// the caller owns the resulting geometries and materials and decides when to migrate them.

export const MARKING_CATALOG = Object.freeze({
  laneLine: Object.freeze({ color: '#dedbd0', width: 0.12, kind: 'horizontal' }),
  stopLine: Object.freeze({ color: '#dedbd0', width: 0.4, kind: 'horizontal' }),
  zebraCrossing: Object.freeze({ color: '#dedbd0', width: 0.5, kind: 'horizontal' }),
  directionalArrow: Object.freeze({ color: '#dedbd0', width: 0.14, kind: 'horizontal' }),
  parkingBay: Object.freeze({ color: '#dedbd0', width: 0.07, kind: 'horizontal' }),
});

const DEFAULTS = Object.freeze({
  elevation: 0.035,
  sample: 1.2,
  dash: 2.2,
  dashPeriod: 5.9,
  edgeWidth: 0.12,
  centreWidth: 0.15,
  stopLineWidth: 0.4,
  arrowLineWidth: 0.14,
  parkingLineWidth: 0.07,
  zebraStripeWidth: 0.5,
  zebraGap: 0.5,
  stopBack: 6.5,
  stopInset: 0.3,
  parkingGap: 0.35,
  parkingParallelLength: 5.2,
  parkingPerpendicularLength: 2.5,
  parkingDiagonalLength: 2.8,
  parkingDepth: 4.8,
  controlSnap: 3,
  crossingSnap: 8,
});
const EDGE_CLASSES = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link']);

const finite = Number.isFinite;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const LOCAL_ZEBRA_LENGTH = 3.2;
const WIDER_CROSSING_ROADS = new Set(['trunk', 'primary', 'primary_link', 'secondary', 'secondary_link']);

// Road classes approximate the regulation's distinction between local roads and larger roads.
export const zebraLengthForRoad = road => WIDER_CROSSING_ROADS.has(road?.k) ? 4 : LOCAL_ZEBRA_LENGTH;

export function crossingHasPaint(crossing) {
  if (!crossing) return false;
  const markings = crossing.markings ?? crossing['crossing:markings'];
  return crossing.cr !== 'unmarked' && crossing.den !== 'unmarked' &&
    markings !== 'no' && markings !== 'unmarked';
}

/**
 * Emit terrain-following white bars for one surveyed or procedural crossing.
 * The extents are measured across the road in metres; the paint mask must
 * exclude curbs, islands, buildings, and other non-carriageway surfaces.
 */
export function paintZebraCrossing({ x, z, tx, tz, e1, e2 }, {
  groundY, emit, paintable = () => true, elevation = 0.025,
  width = MARKING_CATALOG.zebraCrossing.width, gap = 0.5, length = LOCAL_ZEBRA_LENGTH,
}) {
  if (![x, z, tx, tz, e1, e2, elevation, width, gap, length].every(finite) ||
    e1 < 0 || e2 < 0 || width <= 0 || gap < 0 || length <= 0) return 0;
  const magnitude = Math.hypot(tx, tz);
  if (magnitude < 1e-4) return 0;
  tx /= magnitude; tz /= magnitude;
  const nx = -tz, nz = tx;
  const edge = 0.25, usableWidth = e1 + e2 - edge * 2;
  if (usableWidth < width) return 0;
  const pitch = width + gap, bars = 1 + Math.floor((usableWidth - width) / pitch);
  const first = (e1 - e2 - (bars - 1) * pitch) / 2;
  const segments = Math.ceil(length / 0.65);
  let painted = 0;
  for (let bar = 0; bar < bars; bar++) {
    const lateral = first + bar * pitch;
    const centerX = x + nx * lateral, centerZ = z + nz * lateral;
    const point = (forward, side) => [centerX + tx * forward + nx * side, centerZ + tz * forward + nz * side];
    let active = false, run = [];
    const sections = [];
    let fragmentStart = null;
    const flushSlope = () => {
      if (run.length < 2) return;
      const start = run[0], end = run[run.length - 1];
      sections.push([start, end]);
      run = [];
    };
    const flushFragment = () => {
      flushSlope();
      const end = sections[sections.length - 1]?.[1].distance;
      if (fragmentStart !== null && end - fragmentStart >= Math.min(1.2, length) - 1e-4) {
        for (const [start, finish] of sections) {
          emit([start.left, finish.left, finish.right, start.right], bar, start.distance, finish.distance);
        }
        active = true;
      }
      sections.length = 0;
      fragmentStart = null;
    };
    const edgeAt = distance => {
      const left = point(distance, width / 2), right = point(distance, -width / 2);
      if (!paintable(...left) || !paintable(...right)) return null;
      const ly = groundY(...left) + elevation, ry = groundY(...right) + elevation;
      if (!finite(ly) || !finite(ry)) return null;
      return { distance, left: [left[0], ly, left[1]], right: [right[0], ry, right[1]] };
    };
    let previous = edgeAt(-length / 2);
    for (let section = 0; section < segments; section++) {
      const end = length * ((section + 1) / segments - 0.5), next = edgeAt(end);
      const start = previous;
      previous = next;
      if (!start || !next) { flushFragment(); continue; }
      const mid = (start.distance + end) / 2;
      if (!paintable(...point(mid, width / 2)) || !paintable(...point(mid, -width / 2)) ||
        !paintable(...point(mid, 0))) { flushFragment(); continue; }
      if (fragmentStart === null) fragmentStart = start.distance;
      if (run.length > 1) {
        const first = run[0];
        const followsSlope = p => {
          const t = (p.distance - first.distance) / (end - first.distance);
          return Math.abs(first.left[1] + t * (next.left[1] - first.left[1]) - p.left[1]) <= 0.015 &&
            Math.abs(first.right[1] + t * (next.right[1] - first.right[1]) - p.right[1]) <= 0.015;
        };
        if (!run.slice(1).every(followsSlope)) flushSlope();
      }
      if (!run.length) run.push(start);
      run.push(next);
    }
    flushFragment();
    if (active) painted++;
  }
  return painted;
}
const roadPoints = road => {
  if (!Array.isArray(road?.p) || road.p.length < 4 || road.p.length % 2) return [];
  const points = [];
  for (let i = 0; i + 1 < road.p.length; i += 2) {
    const x = +road.p[i], z = +road.p[i + 1];
    if (!finite(x) || !finite(z)) return [];
    if (!points.length || Math.hypot(x - points[points.length - 1].x, z - points[points.length - 1].z) > 1e-5) points.push({ x, z });
  }
  return points.length > 1 ? points : [];
};

function makeRoute(road) {
  const points = roadPoints(road);
  if (points.length < 2) return null;
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { road, points, cumulative, length: cumulative[cumulative.length - 1] };
}

function at(route, distance) {
  const { points, cumulative, length } = route;
  const d = clamp(distance, 0, length);
  let lo = 0, hi = cumulative.length - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (cumulative[mid] <= d) lo = mid; else hi = mid; }
  const a = points[lo], b = points[lo + 1], span = cumulative[lo + 1] - cumulative[lo];
  const tx = (b.x - a.x) / span, tz = (b.z - a.z) / span, t = (d - cumulative[lo]) / span;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx, tz, distance: d };
}

function nearest(routes, x, z, maxDistance = Infinity) {
  let best = null, bestD2 = maxDistance * maxDistance;
  for (const route of routes) for (let i = 0; i + 1 < route.points.length; i++) {
    const a = route.points[i], b = route.points[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
    const qx = a.x + dx * t, qz = a.z + dz * t, d2 = (qx - x) ** 2 + (qz - z) ** 2;
    if (d2 < bestD2) {
      const segLength = Math.sqrt(len2), distance = route.cumulative[i] + segLength * t;
      bestD2 = d2; best = { route, ...at(route, distance), distance2: d2 };
    }
  }
  return best;
}

function createBuffers() {
  return { laneLine: [], stopLine: [], zebraCrossing: [], directionalArrow: [], parkingBay: [] };
}

/** Emit one upward-facing paint strip, sampling the road at each corner and splitting on nonlinear slopes. */
export function paintRoadStrip(x0, z0, x1, z1, halfWidth, groundY, elevation, emit, depth = 0) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
  if (!(len > 1e-4) || !(halfWidth > 0)) return;
  const nx = -dz / len * halfWidth, nz = dx / len * halfWidth;
  const corners = [[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]]
    .map(([x, z]) => [x, groundY(x, z) + elevation, z]);
  if (!corners.every(p => finite(p[1]))) return;
  if (depth < 3 && len > 1.5) {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const ly = groundY(mx + nx, mz + nz) + elevation;
    const cy = groundY(mx, mz) + elevation;
    const ry = groundY(mx - nx, mz - nz) + elevation;
    if (finite(ly) && finite(cy) && finite(ry)) {
      const linL = (corners[0][1] + corners[1][1]) / 2;
      const linR = (corners[3][1] + corners[2][1]) / 2;
      const linC = (linL + linR) / 2;
      if (Math.abs(ly - linL) > 0.012 || Math.abs(ry - linR) > 0.012 || Math.abs(cy - linC) > 0.012) {
        paintRoadStrip(x0, z0, mx, mz, halfWidth, groundY, elevation, emit, depth + 1);
        paintRoadStrip(mx, mz, x1, z1, halfWidth, groundY, elevation, emit, depth + 1);
        return;
      }
    }
  }
  emit(corners);
}

// Paired bars at the tapered split of two carriageways, as on Viale
// Regione Siciliana Sud. Walk away from the join, regardless of way order.
// Photo: https://www.palermomania.it/news/mobilita-palermo/lavori-e-distribuzione-limitazioni-al-traffico-in-viale-regione-siciliana-sud-e-nelle-vie-limitrofe-per-132-giorni-135558.html
// Project against the local segment: the tangent at the join can already
// be obsolete at the next bend. Never hatch a grass or concrete island.
export function goreChevron(x, z, dx, dz, road, slipHalf, asphalt) {
  const vx = road.x1 - road.x0, vz = road.z1 - road.z0;
  const len = Math.hypot(vx,vz);
  if (len < .05) return null;
  const t = ((x-road.x0)*vx + (z-road.z0)*vz) / (len*len);
  if (t < 0 || t > 1) return null;
  const qx = road.x0 + t*vx, qz = road.z0 + t*vz;
  const d = Math.hypot(x-qx,z-qz), gap = d-road.hw-slipHalf;
  if (gap < 1.8 || gap > 6.5) return null;
  const nx = (x-qx)/d, nz = (z-qz)/d;
  const ax = qx+nx*(road.hw+.3), az = qz+nz*(road.hw+.3);
  const bx = x-nx*(slipHalf+.3), bz = z-nz*(slipHalf+.3);
  const reach = Math.min(1.9, .4*(gap-.6));
  const back = (vx*dx + vz*dz > 0 ? -reach : reach)/len;
  const mx = (ax+bx)*.5 + vx*back, mz = (az+bz)*.5 + vz*back;
  if (!paintedSpan(ax, az, mx, mz, asphalt) || !paintedSpan(mx, mz, bx, bz, asphalt)) return null;
  return { ax, az, bx, bz, mx, mz };
}

export function paintedSpan(x, z, u, v, asphalt) {
  const length = Math.hypot(u-x, v-z);
  if (length < .05 || length > 4.8) return false;
  const steps = Math.ceil(length*2);
  const nx = (v-z)*.21/length, nz = (x-u)*.21/length;
  for (let i = 0; i <= steps; i++) {
    const px = x+(u-x)*i/steps, pz = z+(v-z)*i/steps;
    if (!asphalt(px,pz) || !asphalt(px+nx,pz+nz) || !asphalt(px-nx,pz-nz)) return false;
  }
  return true;
}

function appendTriangles(target, corners) {
  for (const index of [0, 1, 2, 0, 2, 3]) target.push(...corners[index]);
}

function appendStroke(out, kind, a, b, width, groundY, elevation) {
  paintRoadStrip(a.x, a.z, b.x, b.z, width / 2, groundY, elevation, corners => appendTriangles(out[kind], corners));
}

function lineAtOffset(route, distance, fraction) {
  const p = at(route, distance), width = +(route.road.cw || route.road.w || 0);
  const side = width * (fraction - 0.5), nx = -p.tz, nz = p.tx;
  return { x: p.x + nx * side, z: p.z + nz * side };
}

function appendRoadLine(out, route, fraction, style, width, options) {
  const { sample, dash, dashPeriod, groundY, elevation } = options;
  const inset = Math.min(0.5, route.length * 0.1), start = inset, end = route.length - inset;
  if (end <= start) return;
  if (style === 'solid') {
    for (let d = start; d < end;) {
      const next = Math.min(end, d + sample), a = lineAtOffset(route, d, fraction), b = lineAtOffset(route, next, fraction);
      appendStroke(out, 'laneLine', a, b, width, groundY, elevation); d = next;
    }
    return;
  }
  const first = Math.floor(start / dashPeriod), last = Math.ceil(end / dashPeriod);
  for (let k = first; k < last; k++) {
    let d = Math.max(start, k * dashPeriod), dashEnd = Math.min(end, k * dashPeriod + dash);
    while (dashEnd - d > 1e-4) {
      const next = Math.min(dashEnd, d + sample), a = lineAtOffset(route, d, fraction), b = lineAtOffset(route, next, fraction);
      appendStroke(out, 'laneLine', a, b, width, groundY, elevation); d = next;
    }
  }
}

function appendLaneMarkings(out, routes, options) {
  for (const route of routes) {
    const road = route.road, width = +(road.cw || road.w || 0), lanes = clamp(Math.round(+road.l || width / 3.2), 1, 8);
    if (width < 4.8 || route.length < 3) continue;
    if (road.o) {
      for (let i = 1; i < lanes; i++) appendRoadLine(out, route, i / lanes, 'dash', options.centreWidth, options);
    } else if (lanes >= 4) {
      appendRoadLine(out, route, 0.5, 'solid', options.centreWidth, options);
      for (let i = 1; i < lanes; i++) if (i !== lanes / 2) appendRoadLine(out, route, i / lanes, 'dash', options.edgeWidth, options);
    } else appendRoadLine(out, route, 0.5, 'dash', options.centreWidth, options);

    if (EDGE_CLASSES.has(road.k) || width >= 10) {
      appendRoadLine(out, route, 0.035, 'solid', options.edgeWidth, options);
      appendRoadLine(out, route, 0.965, 'solid', options.edgeWidth, options);
    }
  }
}

function appendStops(out, routes, controls, options) {
  for (const control of controls) {
    if (!finite(+control.x) || !finite(+control.z)) continue;
    const hit = nearest(routes, +control.x, +control.z, options.controlSnap);
    if (!hit) continue;
    const route = hit.route, road = route.road, half = +(road.cw || road.w || 0) / 2;
    if (half < 2) continue;
    for (const dir of [1, -1]) {
      if ((road.o === 1 && dir < 0) || (road.o === -1 && dir > 0)) continue;
      const p = at(route, hit.distance - dir * options.stopBack);
      const tx = p.tx * dir, tz = p.tz * dir, rx = -tz, rz = tx;
      const start = road.o ? -half + options.stopInset : options.stopInset;
      const end = half - options.stopInset;
      if (end - start < 0.8) continue;
      appendStroke(out, 'stopLine', { x: p.x + rx * start, z: p.z + rz * start }, { x: p.x + rx * end, z: p.z + rz * end }, options.stopLineWidth, options.groundY, options.elevation);
    }
  }
}

function appendCrossings(out, routes, crossings, options) {
  const placed = [];
  for (const crossing of crossings) {
    if (!crossing || !finite(+crossing.x) || !finite(+crossing.z) || !crossingHasPaint(crossing)) continue;
    const hit = nearest(routes, +crossing.x, +crossing.z, options.crossingSnap);
    if (!hit) continue;
    if (placed.some(p => (p.x - hit.x) ** 2 + (p.z - hit.z) ** 2 < 2.25)) continue;
    const roadWidth = +(hit.route.road.cw || hit.route.road.w || 0);
    if (roadWidth < 3) continue;
    const half = roadWidth / 2;
    const bars = paintZebraCrossing({ ...hit, e1: half, e2: half }, {
      groundY: options.groundY, elevation: options.elevation, width: options.zebraStripeWidth,
      gap: options.zebraGap, length: options.zebraLength ?? zebraLengthForRoad(hit.route.road), paintable: options.paintable,
      emit: corners => appendTriangles(out.zebraCrossing, corners),
    });
    if (bars > 0) placed.push({ x: hit.x, z: hit.z });
  }
}

function arrowHeading(heading, direction) {
  if (direction === 'left') return heading + Math.PI / 2;
  if (direction === 'right') return heading - Math.PI / 2;
  return heading;
}

function appendArrows(out, arrows, options) {
  for (const arrow of arrows) {
    if (!finite(+arrow.x) || !finite(+arrow.z)) continue;
    const direction = arrow.direction || 'straight';
    if (!['straight', 'left', 'right'].includes(direction)) continue;
    const length = clamp(+arrow.length || 2.4, 1, 6), width = clamp(+arrow.width || 0.8, 0.35, 2);
    const rawHeading = finite(+arrow.heading) ? +arrow.heading : finite(+arrow.th) ? +arrow.th : 0;
    const heading = arrowHeading(rawHeading, direction);
    const tx = Math.sin(heading), tz = Math.cos(heading), rx = tz, rz = -tx;
    const point = (forward, lateral) => ({ x: +arrow.x + tx * forward + rx * lateral, z: +arrow.z + tz * forward + rz * lateral });
    const tail = point(-length * 0.5, 0), headBase = point(length * 0.12, 0), tip = point(length * 0.5, 0);
    const wing = width * 0.5, wingBack = width * 0.3;
    appendStroke(out, 'directionalArrow', tail, headBase, options.arrowLineWidth, options.groundY, options.elevation);
    appendStroke(out, 'directionalArrow', headBase, point(length * 0.12 - 0.55, wing), options.arrowLineWidth, options.groundY, options.elevation);
    appendStroke(out, 'directionalArrow', point(length * 0.12 - 0.55, wing), tip, options.arrowLineWidth, options.groundY, options.elevation);
    appendStroke(out, 'directionalArrow', headBase, point(length * 0.12 - 0.55, -wing), options.arrowLineWidth, options.groundY, options.elevation);
    appendStroke(out, 'directionalArrow', point(length * 0.12 - 0.55, -wing), tip, options.arrowLineWidth, options.groundY, options.elevation);
  }
}

function appendParking(out, routes, options) {
  for (const route of routes) {
    const road = route.road, sides = typeof road.pk === 'string' ? road.pk : '';
    if (!sides || route.length < 8) continue;
    const roadWidth = +(road.cw || road.w || 0);
    for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
      const mode = sides[sideIndex];
      if (!['p', 'q', 'd'].includes(mode)) continue;
      const bayLength = mode === 'q' ? options.parkingPerpendicularLength : mode === 'd' ? options.parkingDiagonalLength : options.parkingParallelLength;
      const depth = mode === 'p' ? 2 : options.parkingDepth, step = bayLength + options.parkingGap;
      const count = Math.floor((route.length - 2) / step);
      for (let i = 0; i < count; i++) {
        const centre = 1 + step * i + bayLength / 2, p = at(route, centre), side = sideIndex === 0 ? 1 : -1;
        const nx = -p.tz * side, nz = p.tx * side, offset = roadWidth / 2 + depth / 2;
        const centrePoint = { x: p.x + nx * offset, z: p.z + nz * offset };
        const along = bayLength / 2, across = depth / 2;
        const corner = (s, n) => ({ x: centrePoint.x + p.tx * s + nx * n, z: centrePoint.z + p.tz * s + nz * n });
        const corners = [corner(-along, -across), corner(along, -across), corner(along, across), corner(-along, across)];
        for (let edge = 0; edge < 4; edge++) appendStroke(out, 'parkingBay', corners[edge], corners[(edge + 1) % 4], options.parkingLineWidth, options.groundY, options.elevation);
      }
    }
  }
}

/**
 * Creates deterministic, per-kind non-indexed triangle batches from existing tile records.
 * `roads` use the baked flat `p` coordinate array and `w`/`cw` width; `crossings`, `signals`,
 * and explicit `arrows` use global `x`/`z` coordinates. Road arrows are never inferred from
 * topology. `groundY(x, z)` is required and lets the owner project onto its active terrain.
 */
export function generateMarkingBatches({ roads = [], crossings = [], signals = [], arrows = [] } = {}, config = {}) {
  if (typeof config.groundY !== 'function') throw new TypeError('generateMarkingBatches requires groundY(x, z)');
  const options = { ...DEFAULTS, ...config };
  const routes = roads.map(makeRoute).filter(Boolean), buffers = createBuffers();
  appendLaneMarkings(buffers, routes, options);
  appendStops(buffers, routes, signals, options);
  appendCrossings(buffers, routes, crossings, options);
  appendArrows(buffers, arrows, options);
  appendParking(buffers, routes, options);
  return Object.freeze(Object.fromEntries(Object.entries(buffers).map(([kind, data]) => [kind, new Float32Array(data)])));
}

/**
 * Converts generated batches to caller-owned Three.js BufferGeometry objects without creating
 * meshes/Object3Ds. Supply the project's imported Three.js namespace to keep this module easy to
 * test without introducing a runtime package dependency for pure data consumers.
 */
export function createMarkingGeometries(THREE, batches) {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) throw new TypeError('createMarkingGeometries requires Three.js BufferGeometry classes');
  const geometries = new Map();
  for (const [kind, positions] of Object.entries(batches || {})) {
    if (!MARKING_CATALOG[kind] || !(positions instanceof Float32Array) || positions.length === 0 || positions.length % 9) continue;
    const normals = new Float32Array(positions.length);
    for (let i = 0; i < normals.length; i += 3) normals[i + 1] = 1;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    geometries.set(kind, geometry);
  }
  return geometries;
}

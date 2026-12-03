// Compile-time & offline geometry topology analyzer.
// Operates strictly on demand outside frame loops; never alters the input BufferGeometry.

import { GEOMETRIC_STANDARD } from './parametric-geometry.js';

function quantKey(x, y, z, invEps) {
  return `${Math.round(x * invEps)},${Math.round(y * invEps)},${Math.round(z * invEps)}`;
}

function edgeKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Extracts topological graph, connected components, openings, signed volume, and surface area.
 * @param {object} geometry THREE.BufferGeometry
 * @param {{ weldEpsilonM?: number }} [options]
 * @returns {object}
 */
export function analyzeTopology(geometry, { weldEpsilonM = GEOMETRIC_STANDARD.weldEpsilonM } = {}) {
  const posAttr = geometry?.attributes?.position;
  if (!posAttr) throw new TypeError('analyzeTopology: expected BufferGeometry with position attribute');
  const invEps = 1 / Math.max(1e-8, weldEpsilonM);
  const index = geometry.index ? geometry.index.array : null;
  const triCount = Math.floor((index ? index.length : posAttr.count) / 3);

  const vertMap = new Map();
  const vertices = [];
  const rawToTopo = new Int32Array(posAttr.count);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      rawToTopo[i] = -1;
      continue;
    }
    const key = quantKey(x, y, z, invEps);
    let id = vertMap.get(key);
    if (id === undefined) {
      id = vertices.length;
      vertMap.set(key, id);
      vertices.push([x, y, z]);
    }
    rawToTopo[i] = id;
  }

  const faces = [];
  const edges = new Map();
  let totalArea = 0;
  let signedVolume = 0;
  let degenerateTriangles = 0;

  for (let t = 0; t < triCount; t++) {
    const r0 = index ? index[t * 3] : t * 3;
    const r1 = index ? index[t * 3 + 1] : t * 3 + 1;
    const r2 = index ? index[t * 3 + 2] : t * 3 + 2;
    const v0 = rawToTopo[r0] ?? -1;
    const v1 = rawToTopo[r1] ?? -1;
    const v2 = rawToTopo[r2] ?? -1;
    if (v0 < 0 || v1 < 0 || v2 < 0 || v0 === v1 || v1 === v2 || v2 === v0) {
      degenerateTriangles++;
      continue;
    }
    const p0 = vertices[v0], p1 = vertices[v1], p2 = vertices[v2];
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const twiceArea = Math.hypot(cx, cy, cz);
    if (twiceArea <= 1e-10) {
      degenerateTriangles++;
      continue;
    }
    const area = twiceArea * 0.5;
    totalArea += area;
    const vol = (p0[0] * (p1[1] * p2[2] - p1[2] * p2[1])
      - p0[1] * (p1[0] * p2[2] - p1[2] * p2[0])
      + p0[2] * (p1[0] * p2[1] - p1[1] * p2[0])) / 6;
    signedVolume += vol;

    const faceIdx = faces.length;
    const normal = [cx / twiceArea, cy / twiceArea, cz / twiceArea];
    faces.push({ index: faceIdx, verts: [v0, v1, v2], normal, area });

    const pairs = [[v0, v1], [v1, v2], [v2, v0]];
    for (const [a, b] of pairs) {
      const ek = edgeKey(a, b);
      let e = edges.get(ek);
      if (!e) {
        e = { a: Math.min(a, b), b: Math.max(a, b), directed: [], faces: [] };
        edges.set(ek, e);
      }
      e.directed.push([a, b]);
      e.faces.push(faceIdx);
    }
  }

  // Adjacency + connected components across shared edges
  const faceAdj = Array.from({ length: faces.length }, () => []);
  const boundaryEdges = [];
  const nonManifoldEdges = [];
  let opposingWindingEdges = 0;

  for (const e of edges.values()) {
    if (e.faces.length === 1) {
      boundaryEdges.push({ a: e.directed[0][0], b: e.directed[0][1], face: e.faces[0] });
    } else {
      if (e.faces.length > 2) nonManifoldEdges.push(e);
      if (e.directed.length === 2 && e.directed[0][0] === e.directed[1][0] && e.directed[0][1] === e.directed[1][1]) {
        opposingWindingEdges++;
      }
      for (let i = 0; i < e.faces.length; i++) {
        for (let j = i + 1; j < e.faces.length; j++) {
          faceAdj[e.faces[i]].push(e.faces[j]);
          faceAdj[e.faces[j]].push(e.faces[i]);
        }
      }
    }
  }

  const visited = new Uint8Array(faces.length);
  const components = [];
  const queue = [];
  for (let f = 0; f < faces.length; f++) {
    if (visited[f]) continue;
    visited[f] = 1;
    queue.push(f);
    const compFaces = [];
    let compArea = 0;
    while (queue.length) {
      const cur = queue.pop();
      compFaces.push(cur);
      compArea += faces[cur].area;
      for (const nxt of faceAdj[cur]) {
        if (!visited[nxt]) {
          visited[nxt] = 1;
          queue.push(nxt);
        }
      }
    }
    components.push({ id: components.length, faceCount: compFaces.length, area: compArea, faces: compFaces });
  }

  const isClosed = faces.length > 0 && boundaryEdges.length === 0 && nonManifoldEdges.length === 0;
  return {
    rawVertexCount: posAttr.count,
    uniqueVertexCount: vertices.length,
    triangleCount: triCount,
    validFaceCount: faces.length,
    degenerateTriangles,
    edgeCount: edges.size,
    boundaryEdgeCount: boundaryEdges.length,
    nonManifoldEdgeCount: nonManifoldEdges.length,
    opposingWindingEdges,
    componentCount: components.length,
    isClosedSolid: isClosed,
    isOpenSurface: boundaryEdges.length > 0,
    surfaceArea: totalArea,
    signedVolume: isClosed ? signedVolume : 0,
    hasInvertedWinding: isClosed && signedVolume < -1e-7,
    vertices,
    faces,
    boundaryEdges,
    components,
  };
}

/**
 * Chains boundary edges from a topology analysis into ordered opening contours.
 * @param {object} topology Output of analyzeTopology()
 * @returns {Array<{ closed: boolean, points: number[][], bounds: object, center: number[] }>}
 */
export function detectOpenings(topology) {
  const edges = topology?.boundaryEdges || [];
  if (!edges.length) return [];
  const nextByStart = new Map();
  for (const e of edges) {
    let list = nextByStart.get(e.a);
    if (!list) nextByStart.set(e.a, list = []);
    list.push(e);
  }
  const used = new Set();
  const loops = [];
  for (const startEdge of edges) {
    if (used.has(startEdge)) continue;
    used.add(startEdge);
    const vertIds = [startEdge.a, startEdge.b];
    let closed = false;
    let cur = startEdge.b;
    while (true) {
      if (cur === vertIds[0]) { closed = true; break; }
      const candidates = nextByStart.get(cur) || [];
      const next = candidates.find(c => !used.has(c));
      if (!next) break;
      used.add(next);
      vertIds.push(next.b);
      cur = next.b;
    }
    if (closed) vertIds.pop();
    const points = vertIds.map(id => topology.vertices[id]);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let cx = 0, cy = 0, cz = 0;
    for (const p of points) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
      cx += p[0]; cy += p[1]; cz += p[2];
    }
    const n = points.length || 1;
    loops.push({
      closed,
      points,
      bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
      center: [cx / n, cy / n, cz / n],
    });
  }
  return loops;
}

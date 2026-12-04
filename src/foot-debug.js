// Optional diagnostics for pedestrian, vehicle, building wall, contact, sweep, and recorder overlays.
// This module is imported only for ?footdebug or ?colldebug and shares one reusable line
// buffer. It neither creates objects nor scans the world in normal gameplay.
import * as THREE from 'three';
import { FOOT_RADIUS } from './vehicles/vehicle-contact.js';
import { GEOMETRIC_STANDARD } from './geometry/parametric-geometry.js';

const MAX_VERTICES = 20000, RANGE = 28, SEGMENTS = 20, CONTACT_SLOTS = 24;
const COLORS = {
  actor: [0.2, 1, 0.3], interaction: [1, 0.8, 0.1], prop: [0.3, 0.7, 1],
  vehicle: [1, 0.55, 0.1], selected: [1, 0.12, 0.4], exit: [0.25, 1, 1], camera: [0.85, 0.4, 1],
  wall: [0.35, 0.78, 1], contact: [1, 0.2, 0.25], normal: [1, 0.92, 0.25], sweep: [0.65, 1, 0.35],
  bucket: [0.45, 0.45, 0.55],
};

export function createFootDebug({ scene, groundY, props, camera, walls2d = null, world = null, hooks = null }) {
  const positions = new Float32Array(MAX_VERTICES * 3), colors = new Float32Array(MAX_VERTICES * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, toneMapped: false });
  const lines = new THREE.LineSegments(geometry, material); lines.frustumCulled = false; lines.renderOrder = 1000; scene.add(lines);
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:8px;top:90px;z-index:900;max-width:340px;padding:7px 9px;border-radius:6px;background:#111d;color:#fff;font:11px/1.35 monospace';
  const label = document.createElement('div');
  label.style.cssText = 'pointer-events:none;white-space:pre-line';
  const recBtn = document.createElement('button');
  recBtn.type = 'button';
  recBtn.textContent = 'Esporta JSON collisioni';
  recBtn.style.cssText = 'margin-top:6px;font:11px monospace;padding:3px 6px;cursor:pointer';
  wrap.append(label, recBtn);
  document.body.appendChild(wrap);

  // Zero-alloc fixed contact ring buffer wired only while diagnostics are open
  const contacts = Array.from({ length: CONTACT_SLOTS }, () => ({ active: false, kind: '', x: 0, y: 0, z: 0, nx: 0, nz: 0, pen: 0 }));
  let contactCursor = 0;
  const issueLog = [];
  let prevHook = null;
  if (hooks) {
    prevHook = hooks.onContact || null;
    hooks.onContact = (kind, x, y, z, nx, nz, pen) => {
      const slot = contacts[contactCursor];
      slot.active = true; slot.kind = kind; slot.x = x; slot.y = y; slot.z = z;
      slot.nx = nx; slot.nz = nz; slot.pen = pen;
      contactCursor = (contactCursor + 1) % CONTACT_SLOTS;
      if (prevHook) prevHook(kind, x, y, z, nx, nz, pen);
    };
  }

  let count = 0, textAt = 0, lastSnapshot = null;
  const yAt = (x, z) => groundY(x, z) + 0.08;
  function vertex(x, y, z, color) {
    if (count >= MAX_VERTICES) return;
    let o = count++ * 3; positions[o] = x; positions[o + 1] = y; positions[o + 2] = z;
    colors[o] = color[0]; colors[o + 1] = color[1]; colors[o + 2] = color[2];
  }
  function line(x1, y1, z1, x2, y2, z2, color) {
    if (count + 2 > MAX_VERTICES) return;
    vertex(x1, y1, z1, color); vertex(x2, y2, z2, color);
  }
  function circle(x, z, radius, color, y = yAt(x, z)) {
    for (let i = 0; i < SEGMENTS; i++) {
      const a = i * Math.PI * 2 / SEGMENTS, b = (i + 1) * Math.PI * 2 / SEGMENTS;
      line(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius, x + Math.cos(b) * radius, y, z + Math.sin(b) * radius, color);
    }
  }
  function box(x, z, h, length, width, color) {
    if (!Number.isFinite(x + z + h + length + width)) return;
    const c = Math.cos(h), s = Math.sin(h), hx = width / 2, hz = length / 2, y = yAt(x, z);
    const x0 = x - c * hx - s * hz, z0 = z + s * hx - c * hz;
    const x1 = x + c * hx - s * hz, z1 = z - s * hx - c * hz;
    const x2 = x + c * hx + s * hz, z2 = z - s * hx + c * hz;
    const x3 = x - c * hx + s * hz, z3 = z + s * hx + c * hz;
    line(x0, y, z0, x1, y, z1, color); line(x1, y, z1, x2, y, z2, color);
    line(x2, y, z2, x3, y, z3, color); line(x3, y, z3, x0, y, z0, color);
  }
  function point(x, z, color) {
    const y = yAt(x, z); circle(x, z, 0.18, color, y); line(x, y, z, x, y + 1.2, z, color);
  }
  function prop(kind, x, z, h, length, width, ref) {
    const color = currentSelected === ref ? COLORS.selected : COLORS.prop;
    if (kind === 'box') box(x, z, h, length, width, color); else circle(x, z, length, color);
  }

  function recordIssue(note = 'manual') {
    if (!lastSnapshot) return null;
    const ti = Math.floor(lastSnapshot.x / 500), tj = Math.floor(lastSnapshot.z / 500);
    const walls = [];
    walls2d?.query?.(lastSnapshot.x - 10, lastSnapshot.z - 10, lastSnapshot.x + 10, lastSnapshot.z + 10, (s) => {
      if (walls.length < 40) walls.push({ seg: [s[0], s[1], s[2], s[3]], top: s.top ?? null, nx: s.nx ?? null, nz: s.nz ?? null });
    });
    const entry = {
      timestamp: new Date().toISOString(),
      note,
      unit: GEOMETRIC_STANDARD.unit,
      position: [lastSnapshot.x, lastSnapshot.y, lastSnapshot.z],
      tile: [ti, tj],
      tileDetail: world?.detailAt?.(lastSnapshot.x, lastSnapshot.z) ?? null,
      insideSolidBuilding: world?.insideSolidBuilding?.(lastSnapshot.x, lastSnapshot.z, lastSnapshot.y) ?? false,
      onFoot: lastSnapshot.onFoot,
      speed: lastSnapshot.speed,
      heading: lastSnapshot.heading,
      nearbyWalls: walls,
      recentContacts: contacts.filter((c) => c.active).map((c) => ({ ...c })),
    };
    issueLog.push(entry);
    return entry;
  }

  function exportJson() {
    if (!issueLog.length) recordIssue('export-snapshot');
    const url = URL.createObjectURL(new Blob([JSON.stringify(issueLog, null, 2) + '\n'], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `palermo-collision-report-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  recBtn.addEventListener('click', exportJson);
  if (typeof window !== 'undefined') {
    window.__wcfRecorder = { record: recordIssue, exportJson, log: issueLog };
  }

  let currentSelected = null;
  function update({ actor, onFoot, traffic = [], abandoned = [], current = null, selected = null, interactionRadius = 1.65, collision = false, state = '' }) {
    count = 0; currentSelected = selected?.vehicle || selected || null;
    const ax = actor.x, az = actor.z, ay = yAt(ax, az);
    lastSnapshot = { x: ax, y: ay, z: az, onFoot, speed: Math.hypot(actor.vx || 0, actor.vz || 0), heading: actor.th || 0 };

    if (onFoot) {
      circle(ax, az, FOOT_RADIUS, COLORS.actor, ay); circle(ax, az, FOOT_RADIUS, COLORS.actor, ay + 1.55);
      for (const [dx, dz] of [[FOOT_RADIUS, 0], [-FOOT_RADIUS, 0], [0, FOOT_RADIUS], [0, -FOOT_RADIUS]]) line(ax + dx, ay, az + dz, ax + dx, ay + 1.55, az + dz, COLORS.actor);
      circle(ax, az, interactionRadius, COLORS.interaction, ay);
    }
    // Predicted sweep trajectory lookahead
    if (Number.isFinite(actor.vx) && Number.isFinite(actor.vz)) {
      const look = 0.25;
      line(ax, ay + 0.2, az, ax + actor.vx * look, ay + 0.2, az + actor.vz * look, COLORS.sweep);
    }
    // Nearby building & fence wall segments + spatial grid outline
    walls2d?.query?.(ax - RANGE, az - RANGE, ax + RANGE, az + RANGE, s => {
      const y = Number.isFinite(s.lv) ? s.lv + 0.1 : ay;
      line(s[0], y, s[1], s[2], y, s[3], COLORS.wall);
      if (Number.isFinite(s.nx) && Number.isFinite(s.nz)) {
        const mx = (s[0] + s[2]) * 0.5, mz = (s[1] + s[3]) * 0.5;
        line(mx, y, mz, mx + s.nx * 0.45, y, mz + s.nz * 0.45, COLORS.normal);
      }
    });
    const bx = Math.floor(ax / 16) * 16, bz = Math.floor(az / 16) * 16;
    line(bx, ay, bz, bx + 16, ay, bz, COLORS.bucket);
    line(bx + 16, ay, bz, bx + 16, ay, bz + 16, COLORS.bucket);

    // Recent contact points + normals
    for (let i = 0; i < CONTACT_SLOTS; i++) {
      const c = contacts[i];
      if (!c.active) continue;
      circle(c.x, c.z, Math.max(0.06, Math.min(0.35, c.pen || 0.12)), COLORS.contact, c.y + 0.15);
      line(c.x, c.y + 0.15, c.z, c.x + c.nx * 0.65, c.y + 0.15, c.z + c.nz * 0.65, COLORS.normal);
    }

    props?.debugFootNear?.(ax, az, RANGE, prop);
    for (const v of traffic) {
      if (v.dead || v.fly || !v.ty || (v.x - ax) ** 2 + (v.z - az) ** 2 > RANGE ** 2) continue;
      box(v.x, v.z, v.h || 0, v.ty.L, v.ty.W, currentSelected === v ? COLORS.selected : COLORS.vehicle);
    }
    for (const v of abandoned) {
      const p = v.pose; if (!p || (p.x - ax) ** 2 + (p.z - az) ** 2 > RANGE ** 2) continue;
      box(p.x, p.z, p.th || 0, v.length, v.width, currentSelected === v ? COLORS.selected : COLORS.vehicle);
    }
    if (selected?.vehicle) {
      const v = selected.vehicle, p = v.pose || v, h = p.th ?? p.rot ?? p.h ?? 0;
      const width = v.width || v.sp?.W || v.ty?.W || 1.6, length = v.length || v.sp?.L || v.ty?.L || 3.5;
      const c = Math.cos(h), s = Math.sin(h), dx = ax - p.x, dz = az - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      const side = (lx < 0 ? -1 : 1) * (width * 0.5 + 0.15), forward = Math.max(-length * 0.3, Math.min(length * 0.3, lz));
      point(p.x + c * side + s * forward, p.z - s * side + c * forward, COLORS.interaction);
    }
    if (current) {
      const h = current.th || 0, c = Math.cos(h), s = Math.sin(h), w = current.width * 0.5 + FOOT_RADIUS + 0.3, l = current.length * 0.5 + FOOT_RADIUS + 0.3;
      box(current.x, current.z, h, current.length, current.width, COLORS.vehicle);
      for (const [side, forward] of [[w, 0], [-w, 0], [0, -l], [0, l]]) point(current.x + c * side + s * forward, current.z - s * side + c * forward, COLORS.exit);
    }
    if (camera && (camera.position.x - ax) ** 2 + (camera.position.z - az) ** 2 < RANGE ** 2) {
      const p = camera.position, r = 0.25; line(p.x - r, p.y, p.z, p.x + r, p.y, p.z, COLORS.camera); line(p.x, p.y - r, p.z, p.x, p.y + r, p.z, COLORS.camera); line(p.x, p.y, p.z - r, p.x, p.y, p.z + r, COLORS.camera);
    }
    geometry.setDrawRange(0, count); geometry.attributes.position.needsUpdate = true; geometry.attributes.color.needsUpdate = true;
    const now = performance.now();
    if (now >= textAt) {
      textAt = now + 250;
      const ti = Math.floor(ax / 500), tj = Math.floor(az / 500);
      const insideB = world?.insideSolidBuilding?.(ax, az, ay) ? 'SI' : 'no';
      label.textContent = `DEBUG COLLISIONI WCF\nVerde: personaggio · Azzurro: OBB & muri · Giallo: normali & interazione\nArancio: veicoli · Rosso: contatti ·Lime: sweep\nStato: ${state || (onFoot ? 'a piedi' : 'alla guida')} | Tile (${ti},${tj}) | Dentro edificio: ${insideB}\nCollisione: ${collision ? 'sì' : 'no'} | Pos: ${ax.toFixed(1)}, ${az.toFixed(1)}`;
    }
  }
  function dispose() {
    if (hooks && hooks.onContact) hooks.onContact = prevHook;
    scene.remove(lines); geometry.dispose(); material.dispose(); wrap.remove();
  }
  return { update, dispose, recordIssue, exportJson };
}

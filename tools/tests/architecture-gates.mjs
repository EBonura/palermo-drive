// Architectural quality gates: enforces acyclic runtime modules, foundation layer boundaries, and headless purity.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');

function walkJs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) walkJs(fp, out);
    else if (/\.(m?js)$/.test(ent.name)) out.push(fp);
  }
  return out;
}

const files = [...walkJs(path.join(root, 'src')), ...walkJs(path.join(root, 'assets'))];
const byRel = new Map();
for (const fp of files) {
  const rel = path.relative(root, fp).replace(/\\/g, '/');
  byRel.set(rel, fs.readFileSync(fp, 'utf8'));
}

const edges = new Map();
const impRe = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|import\s*\(\s*)['"]([^'"]+)['"]/g;
for (const [rel, text] of byRel) {
  const deps = [];
  let m;
  impRe.lastIndex = 0;
  while ((m = impRe.exec(text))) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
    if (byRel.has(resolved) && resolved !== rel) deps.push(resolved);
  }
  edges.set(rel, [...new Set(deps)]);
}

// 1) Zero multi-module circular dependencies in runtime src/ and assets/
let idx = 0;
const indices = new Map(), low = new Map(), stack = [], onStack = new Set(), cycles = [];
function strongConnect(v) {
  indices.set(v, idx);
  low.set(v, idx);
  idx++;
  stack.push(v);
  onStack.add(v);
  for (const w of edges.get(v) || []) {
    if (!indices.has(w)) {
      strongConnect(w);
      low.set(v, Math.min(low.get(v), low.get(w)));
    } else if (onStack.has(w)) {
      low.set(v, Math.min(low.get(v), indices.get(w)));
    }
  }
  if (low.get(v) === indices.get(v)) {
    const comp = [];
    while (true) {
      const w = stack.pop();
      onStack.delete(w);
      comp.push(w);
      if (w === v) break;
    }
    if (comp.length > 1) cycles.push(comp);
  }
}
for (const rel of byRel.keys()) {
  if (!indices.has(rel)) strongConnect(rel);
}
assert.deepEqual(cycles, [], `Runtime circular dependencies detected: ${JSON.stringify(cycles)}`);

// 2) Foundation layer boundaries: core geometry/physics/schema/budget modules must never import app/UI/world singletons
const forbiddenUpstreams = new Set(['src/main.js', 'src/ui.js', 'src/world.js', 'src/traffic.js', 'src/props.js', 'src/pedestrians.js']);
const foundationPrefixes = ['src/geometry/', 'src/physics/', 'src/engine/assets/', 'src/architecture/'];
const foundationExact = new Set(['src/slice.js', 'src/texture-engine.js', 'src/vehicles/vehicle-construction.js', 'src/vehicles/parametric-vehicles.js']);

for (const [rel, deps] of edges) {
  const isFoundation = foundationExact.has(rel) || foundationPrefixes.some((p) => rel.startsWith(p));
  if (!isFoundation) continue;
  for (const dep of deps) {
    assert.equal(forbiddenUpstreams.has(dep), false, `Layer violation: ${rel} must not import ${dep}`);
  }
}

// 3) Headless purity for parametric vehicle & geometry builders
for (const rel of ['src/geometry/parametric-geometry.js', 'src/vehicles/vehicle-construction.js', 'src/vehicles/parametric-vehicles.js']) {
  const text = byRel.get(rel);
  assert.ok(text, `Missing ${rel}`);
  assert.equal(/\b(window|document)\./.test(text), false, `Headless purity violation in ${rel}`);
}

// 4) Zero empty catch blocks, duplicate math helpers (outside math.js / startmap.js), or unused named imports in non-monument src/
const singleLineImpRe = /^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/;
for (const [rel, text] of byRel) {
  if (!rel.startsWith('src/')) continue;
  assert.equal(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(text), false, `Empty catch block in ${rel}`);
  if (rel !== 'src/math.js' && rel !== 'src/startmap.js') {
    assert.equal(/(?:^|\n)\s*const\s+clamp\s*=/.test(text), false, `Duplicate clamp helper in ${rel} (use src/math.js)`);
    assert.equal(/(?:^|\n)\s*const\s+wrapPi\s*=/.test(text), false, `Duplicate wrapPi helper in ${rel} (use src/math.js)`);
  }
  if (!rel.startsWith('src/lmc-')) {
    const bodyWithoutImports = text.replace(/^import\b[^;\n]*[;\n]?/gm, '');
    for (const line of text.split(/\r?\n/)) {
      const m = singleLineImpRe.exec(line.trim());
      if (!m) continue;
      for (const spec of m[1].split(',')) {
        const localName = spec.trim().split(/\s+as\s+/).pop().trim();
        if (!localName) continue;
        const wordRe = new RegExp(`\\b${localName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
        assert.equal(wordRe.test(bodyWithoutImports), true, `Unused import "${localName}" in ${rel}`);
      }
    }
  }
}

console.log(`architecture-gates: verified ${byRel.size} runtime modules (0 cycles, boundaries intact, headless-pure, 0 duplicate math/unused imports).`);

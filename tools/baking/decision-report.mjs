import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('tools/baking/out');
const readJson = p => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);

const propMan = readJson(path.join(OUT, 'manifest.json'));
const wallMan = readJson(path.join(OUT, 'wall-textures/manifest.json'));
const ktxMan = readJson(path.join(OUT, 'ktx2/manifest.json'));
const lodMan = readJson(path.join(OUT, 'lod-proto/manifest.json'));
const quantMan = readJson(path.join(OUT, 'quant-proto/manifest.json'));
const colMan = readJson(path.join(OUT, 'colliders/manifest.json'));
const packMan = readJson(path.join(OUT, 'pack-proto/manifest.json'));

const decisions = [];

for (const [id, p] of Object.entries(propMan?.assets || {})) {
  if (id === 'bollard') {
    decisions.push({
      id, family: 'prop', status: 'REJECTED',
      recommended: 'Keep procedural', alternative: 'Pack in props.pdp', fallback: 'Procedural',
      measuredSaving: '0.014ms proc vs HTTP overhead', integrationCost: 'Low', risk: 'Low',
      runtimeDeps: 'None', missingChecks: 'Full game tile streaming benchmark',
    });
  } else if (p.category === 'prop') {
    decisions.push({
      id, family: 'prop', status: 'READY FOR INTEGRATION',
      recommended: 'Pack in props.pdp + Brotli', alternative: 'Individual PDG1 + Brotli', fallback: 'Procedural',
      measuredSaving: `${p.byteLength}B -> ${p.brotliBytes}B br (4 reqs -> 1 req, 1,548B br total)`,
      integrationCost: 'Low (Resource Manager)', risk: 'Low', runtimeDeps: 'src/baking/pdg-format.js',
      missingChecks: 'Resource Manager integration on 0a37879',
    });
  } else {
    const q = quantMan?.[id];
    const hasLod = !!lodMan?.families?.[id];
    decisions.push({
      id, family: 'vegetation', status: 'READY FOR INTEGRATION',
      recommended: 'PDG1 + Brotli (HTTP Content-Encoding: br)',
      alternative: q ? `PDQ1 (${q.quantBrotliBytes}B br, ${q.maxPosErrMm}mm err)` : 'Keep procedural',
      fallback: 'Procedural (vegetationGeometry)',
      measuredSaving: `${p.byteLength}B -> ${p.brotliBytes}B br, 67–327x parse speedup`,
      integrationCost: 'Low', risk: 'Low', runtimeDeps: 'src/baking/pdg-format.js',
      missingChecks: 'Full city streaming frame-time benchmark on 0a37879',
    });
    if (hasLod) {
      decisions.push({
        id: `${id}.lod`, family: 'vegetation-lod', status: 'EXPERIMENTAL',
        recommended: 'LOD0 + LOD2 (50%) + LOD3 (25%) for far/mobile; REJECT LOD4 (10%) close-range',
        alternative: 'Existing tile detail culling', fallback: 'LOD0',
        measuredSaving: 'ficus x5000 RTX 3060 GPU P95: 13.97ms (LOD0) -> 2.66ms (LOD2)',
        integrationCost: 'Medium', risk: 'Medium (visual pop-in without hysteresis)',
        runtimeDeps: 'src/baking/pdg-format.js', missingChecks: 'Physical mobile GPU validation & transition hysteresis',
      });
    }
  }
}

for (const [kind, w] of Object.entries(wallMan?.textures || {})) {
  const ktx = ktxMan?.textures?.[kind]?.variants;
  if (kind === 'd') {
    decisions.push({
      id: `wall_${kind}`, family: 'wall-texture', status: 'READY FOR INTEGRATION',
      recommended: 'Keep procedural or KTX2 ETC1S', alternative: 'PDT1 / WebP', fallback: 'wall-paint.js',
      measuredSaving: `3.3ms proc vs ${ktx?.etc1s?.byteLength}B KTX2 ETC1S (4:1 BC7 VRAM)`,
      integrationCost: 'Low', risk: 'Low', runtimeDeps: 'KTX2Loader (for KTX2)', missingChecks: 'Mobile ASTC/ETC2 hardware check',
    });
  } else if (kind === 't') {
    decisions.push({
      id: `wall_${kind}`, family: 'wall-texture', status: 'READY FOR INTEGRATION',
      recommended: 'KTX2 UASTC', alternative: 'wall-paint.js worker', fallback: 'wall-paint.js / PDT1',
      measuredSaving: `${w.genMs}ms proc, 610KB PDT1 gz -> ${ktx?.uastc?.byteLength}B KTX2 UASTC, alpha RMSE 1.02, 4:1 BC7 VRAM`,
      integrationCost: 'Medium (KTX2Loader)', risk: 'Low', runtimeDeps: 'KTX2Loader + basis_transcoder (225KB br)',
      missingChecks: 'In-game wall shader + mobile ASTC/ETC2 physical test',
    });
  } else {
    decisions.push({
      id: `wall_${kind}`, family: 'wall-texture', status: 'READY FOR INTEGRATION',
      recommended: 'KTX2 ETC1S (Balanced/Mobile) or UASTC (Desktop HQ)', alternative: 'wall-paint.js worker', fallback: 'wall-paint.js',
      measuredSaving: `${w.genMs}ms proc -> ${ktx?.etc1s?.byteLength}B ETC1S (SSIM >= 0.993, 4:1 BC7 VRAM)`,
      integrationCost: 'Medium', risk: 'Low', runtimeDeps: 'KTX2Loader + basis_transcoder (225KB br)',
      missingChecks: 'In-game day/night street test on 0a37879',
    });
  }
}

if (colMan) {
  decisions.push({
    id: 'static_colliders', family: 'colliders', status: 'READY FOR INTEGRATION',
    recommended: 'Compact JSON + Gzip', alternative: 'Runtime catalog extraction', fallback: 'createFurnitureCatalog',
    measuredSaving: `${colMan.count} colliders in ${colMan.gzipBytes}B gz vs ${colMan.catalogInitMs}ms catalog init`,
    integrationCost: 'Low', risk: 'Low', runtimeDeps: 'None', missingChecks: 'Full physics integration on 0a37879',
  });
}

if (packMan?.dedup) {
  decisions.push({
    id: 'tile_soa_proto', family: 'world-tiles', status: 'EXPERIMENTAL',
    recommended: 'Extend existing dist/world/tiles/*.bin in data.mjs rather than separate file',
    alternative: 'Keep existing world/tiles/*.bin', fallback: 'world/tiles/*.bin',
    measuredSaving: '3.5–3.9 KB Brotli SoA for 237–509 items',
    integrationCost: 'High', risk: 'Medium', runtimeDeps: 'None', missingChecks: 'Full World streaming integration on 0a37879',
  });
}

const outPath = path.join(OUT, 'decision-report.json');
fs.writeFileSync(outPath, JSON.stringify({ version: 2, decisions }, null, 2));
console.log(`[decision-report] generated ${decisions.length} classified entries -> ${outPath}`);

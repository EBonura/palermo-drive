// Production build for Palermo Drive: node tools/build/build.mjs  (or: cd tools/build && npm run build)
//
// Reads the unmodified source tree (index.html, src/, assets/, the baked data files) and writes dist/:
//   - one minified, tree-shaken ES module bundle (src/ + three.js + the addons actually imported), hashed name
//   - index.html with the CSS inlined, the import map and the data <script> tags removed
//   - the baked data converted to compact binary blobs (see codec.mjs) unless --data=raw
//   - the other runtime assets copied (tooling and source-only files skipped)
// The development tree and its import map / dev server are never touched.
//
// Flags: --data=bin|raw (default bin)   --no-prune (keep every context building)   --simplify=0.06 (metres, 0 = off)   --out=dist   --minify=false (readable bundle for profiling)   --sourcemap (diagnostic-only external source map for the app bundle)   --online=false (leave out the multiplayer client)   --test-relay (let the page policy reach a relay on localhost, for tools/online)   --src=<project dir>   --env=stg (the staging site, stg.palermo-drive.it: its own relay, no play log, kept out of search engines; see docs/STAGING.md)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import { packMask } from '../../assets/peds/lpc/mask.js';
import sharp from 'sharp';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { driverPages } from './driver-pages.mjs';
import { buildDataBlobs } from './data.mjs';
import { RELAY_URL } from '../../src/online/relay-url.js';
import { MUSIC_BASE } from '../../src/audio/music-url.js';   // the music in a bucket: left out of the site, allowed by the policy
import { PLAYLOG_URL } from '../../src/services/playlog-url.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const flag = (k, d) => { const a = process.argv.find(x => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const ROOT = path.resolve(flag('src', path.resolve(HERE, '../..')));   // --src=<dir> builds another checkout of the project
const DATA_MODE = flag('data', 'bin');
const SMAP = flag('sourcemap', false);
const DIAG_SOURCEMAP = SMAP === true || SMAP === 'true' || SMAP === 'external';
const SPLIT = flag('split', false) === true || flag('split', false) === 'true';
// the play log (src/services/playlog.js): the address in src/services/playlog-url.js, or --playlog=<url> for a local test build (which also lets it send from the test addresses and automated browsers)
// --env=stg builds the staging site (docs/STAGING.md): the page talks to the staging relay (its own rooms and cloud saves, never the live players'), sends no play log,
// and is kept out of search engines (robots.txt, an X-Robots-Tag header on every file through Cloudflare's _headers, no sitemap). The title starts with STG.
const STG = flag('env', '') === 'stg';
// Audition new masters on the staging host without publishing to the shared music bucket.
const previewDir = STG && process.env.PD_STG_MUSIC_DIR;
const previewTracks = previewDir ? fs.readdirSync(previewDir, { withFileTypes: true })
  .filter(e => e.isFile() && /^[a-z0-9_-]+\.m4a$/.test(e.name)).map(e => e.name).sort() : [];
const STG_RELAY = 'wss://relay-stg.palermo-drive.it/r';
const RELAY = STG ? STG_RELAY : RELAY_URL;
const FIELD = STG ? 'https://joinlog-stg-502854225296.europe-west8.run.app/e' : flag('playlog', '') || PLAYLOG_URL;
const PLAYLOG = STG ? '' : flag('playlog', '') || PLAYLOG_URL;
// The build is written next to the target and swapped in at the end, so a server on the target folder never
// serves a half-built site (requests made while it was being rebuilt used to 404, and pages kept the broken images).
const FINAL = path.resolve(ROOT, flag('out', 'dist'));
const OUT = FINAL + '.building';
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);

// The parking fits baked per tile (assets/world/parking.json, tools/bake/parking.mjs) must match the fitting code and the tiles they were baked from: the game would
// quietly test the stale tiles live (slower, never wrong), so a build stops here and says to re-bake instead.
{
  const pj = path.join(ROOT, 'assets/world/parking.json');
  if (fs.existsSync(pj)) {
    const { PARK_FIT_VERSION, parkingTileSizes } = await import(pathToFileURL(path.join(ROOT, 'src/signage/parking.js')).href);
    const bake = JSON.parse(fs.readFileSync(pj, 'utf8')), man = JSON.parse(fs.readFileSync(path.join(ROOT, 'world/manifest.json'), 'utf8'));
    const stale = bake.v !== PARK_FIT_VERSION ? ['version ' + bake.v + ', the code is ' + PARK_FIT_VERSION]
      : Object.entries(bake.tiles).filter(([id, e]) => String(e.n) !== String(parkingTileSizes(man, id))).map(([id]) => id);
    if (stale.length) { console.error(`parking bake out of date (${stale.slice(0, 6).join(', ')}${stale.length > 6 ? '...' : ''}): run node tools/bake/parking.mjs`); process.exit(1); }
  }
}
const kb = n => (n / 1024).toFixed(1) + ' KB';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });

// ---------- 1. data ----------
let dataBlobs = [], hasTiles = false, worldHash = '';   // blobs are decoded (runtime/loader.js) before the game modules run
if (DATA_MODE === 'bin') {
  const simp = flag('simplify', '0.06');
  ({ blobs: dataBlobs, tiles: hasTiles, worldHash } = await buildDataBlobs({ ROOT, OUT, hash, compressedTiles: STG, prune: !flag('no-prune', false), simplify: +simp, log: console.log }));
}

// Surface maps and sprite sheets are also used by the unbundled game. Keep the PNGs
// for development and existing clients. New clients share hashed WebPs, including
// the caller portraits. Keep RGB even behind zero alpha for mipmap filtering.
async function losslessImage(dir, name) {
  const src = path.join(ROOT, 'assets', dir, name + '.png');
  const bytes = await sharp(src).webp({ lossless: true, exact: true, effort: 5 }).toBuffer();
  const file = name + '.' + hash(bytes) + '.webp';
  fs.mkdirSync(path.join(OUT, 'assets', dir), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'assets', dir, file), bytes);
  return JSON.stringify(file);
}
const [atlasFile, scrubFile, detailFile, grainFile, basoleFile, garageFile] = await Promise.all([
  losslessImage('peds/lpc', 'atlas'), losslessImage('textures/sprites', 'scrub'),
  losslessImage('textures/detail', 'palermo'), losslessImage('textures/detail', 'cassaro-grain'),
  losslessImage('textures/detail', 'cassaro-basole'), losslessImage('peds/lpc', 'garage'),
]);

// The outlines of the same people, for the shadows of the 3D crowd (assets/peds/lpc/atlas.js). A .txt because hosts compress text on the way and nothing else: 378 KB of runs, about 65 on the wire.
const outlinesFile = await (async () => {
  const { data, info: { width, height } } = await sharp(path.join(ROOT, 'assets/peds/lpc/atlas.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bytes = packMask(width, height, i => data[i * 4 + 3] > 127), file = 'outlines.' + hash(bytes) + '.txt';
  fs.writeFileSync(path.join(OUT, 'assets/peds/lpc', file), bytes);
  return JSON.stringify(file);
})();

// ---------- 2. JS bundle ----------
// The entry imports the data loader first (top-level await), then main.js, so window.PALERMO_DATA & co exist
// before core.js reads them. In raw mode the classic <script> data files are kept instead.
const entrySrc = DATA_MODE === 'bin'
  ? `import ${JSON.stringify(path.join(ROOT, 'src/services/field.js'))};\nimport ${JSON.stringify('pd-boot-data')};\nimport ${JSON.stringify(path.join(ROOT, 'src/main.js'))};\n`
  : `import ${JSON.stringify(path.join(ROOT, 'src/main.js'))};\n`;

// Optional diagnostics are emitted as separate files next to the app bundle. The
// game imports them dynamically only for their query modes, so ordinary players
// never download them and the application bundle does not absorb the dashboard.
const sideFiles = {};
const sideEntries = { bench: 'src/diag/bench.js', rec: 'src/diag/rec.js' };
for (const [side, rel] of Object.entries(sideEntries)) {
  if (!fs.existsSync(path.join(ROOT, rel))) continue;
  const code = esbuild.transformSync(fs.readFileSync(path.join(ROOT, rel), 'utf8'), { minify: flag('minify', 'true') !== 'false', format: 'esm', target: ['chrome90', 'safari15', 'firefox90'], charset: 'ascii' }).code;
  sideFiles[side] = `${side}.${hash(Buffer.from(code))}.js`; fs.writeFileSync(path.join(OUT, 'js', sideFiles[side]), code);
}

// The work pool's worker (src/workers/worker.js, src/workers/work-pool.js) is a file of its own next to the bundle too: a module worker with the painters it runs bundled in, loaded only when a task first needs it. The bundle learns its hashed name from __PD_WORKER__.
const HYPOT = { inject: [path.join(HERE, 'runtime/hypot.js')] };   // Math.hypot at the price of a square root, the same in every browser: the define below puts it in
const workerCode = esbuild.buildSync({ ...HYPOT, define: { 'Math.hypot': 'pdHypot' }, entryPoints: [path.join(ROOT, 'src/workers/worker.js')], bundle: true, format: 'esm', platform: 'browser', target: ['chrome90', 'safari15', 'firefox90'], minify: flag('minify', 'true') !== 'false', charset: 'ascii', write: false, logLevel: 'warning' }).outputFiles[0].contents;
const workerName = `worker.${hash(Buffer.from(workerCode))}.js`; fs.writeFileSync(path.join(OUT, 'js', workerName), workerCode);
// The car families' worker (src/vehicles/car-worker.js) likewise: a file of its own with the car builder and the parts of three it uses, loaded only when the player on foot comes near such a car.
const carCode = esbuild.buildSync({ ...HYPOT, define: { 'Math.hypot': 'pdHypot' }, entryPoints: [path.join(ROOT, 'src/vehicles/car-worker.js')], bundle: true, format: 'esm', platform: 'browser', target: ['chrome90', 'safari15', 'firefox90'], minify: flag('minify', 'true') !== 'false', charset: 'ascii', nodePaths: [path.join(HERE, 'node_modules')], alias: { three: path.join(HERE, 'node_modules/three/build/three.core.js') }, write: false, logLevel: 'warning' }).outputFiles[0].contents;
const carName = `car-worker.${hash(Buffer.from(carCode))}.js`; fs.writeFileSync(path.join(OUT, 'js', carName), carCode);

import { packUniforms, bindBuiltinUniforms } from './uniform-packing.mjs';
import { oneShaderPass, boundsFromArrays } from './less-garbage.mjs';
import { detachLostContext } from './context-loss.mjs';
import { indexInstanceBindings } from './instance-bindings.mjs';
import { oneObjectLayout } from './object-layout.mjs';
import { worldSpaceCulling, cacheViewLights, projectDepth, staticWorldMatrices, cacheFrameMarks, cacheAttributeVersions, unlitPrograms } from './draw-cache.mjs';

const plugin = {
  name: 'pd',
  setup(b) {
    b.onLoad({ filter: /[\\/]three[\\/]build[\\/]three\.core\.js$/ }, a => ({
      contents: boundsFromArrays(oneObjectLayout(worldSpaceCulling(fs.readFileSync(a.path, 'utf8')))), loader: 'js'
    }));
    b.onLoad({ filter: /[\\/]three[\\/]build[\\/]three\.module\.js$/ }, a => ({
      contents: [oneShaderPass, detachLostContext, indexInstanceBindings, packUniforms, bindBuiltinUniforms, cacheViewLights, projectDepth, staticWorldMatrices, cacheFrameMarks, cacheAttributeVersions, unlitPrograms]
        .reduce((source, transform) => transform(source), fs.readFileSync(a.path, 'utf8')),
      loader: 'js'
    }));
    b.onResolve({ filter: /\/(bench|rec)\.js$/ }, a => a.kind === 'dynamic-import' && sideFiles[path.basename(a.path, '.js')] ? { path: './' + sideFiles[path.basename(a.path, '.js')], external: true } : null);
    if (STG) b.onLoad({ filter: /[\\/]online[\\/]relay-url\.js$/ }, a => {   // the staging relay in place of the live one
      const src = fs.readFileSync(a.path, 'utf8'), out = src.replace(/(export const RELAY_URL = )'[^']*'/, `$1${JSON.stringify(STG_RELAY)}`);
      if (out === src) throw new Error('src/online/relay-url.js changed: cannot set the staging relay (update tools/build/build.mjs)');
      return { contents: out, loader: 'js' };
    });
    b.onResolve({ filter: /^pd-boot-data$/ }, () => ({ path: 'pd-boot-data', namespace: 'pd' }));
    b.onLoad({ filter: /.*/, namespace: 'pd' }, () => ({
      contents: `import { loadBlobs } from ${JSON.stringify(path.join(HERE, 'runtime/loader.js'))};\n` +
        `await loadBlobs(new URL('../', import.meta.url).href, ${JSON.stringify(dataBlobs)}, { tiles: ${hasTiles}, compressedTiles: ${STG}, worldHash: ${JSON.stringify(worldHash)} });\n`,
      resolveDir: ROOT, loader: 'js',
    }));
    // Baked data that modules import as ES modules (assets/traffic/bus-routes.js) comes out of the decoded blobs.
    b.onResolve({ filter: /bus-routes\.js$/ }, a => DATA_MODE === 'bin' ? { path: path.resolve(a.resolveDir, a.path), namespace: 'pd-bus' } : null);
    b.onLoad({ filter: /.*/, namespace: 'pd-bus' }, () => ({ contents: 'const B = window.PD_BUS_ROUTES; export const BUS_ROUTES = B.BUS_ROUTES, BUS_STOPS = B.BUS_STOPS;', loader: 'js' }));
  },
};

// One letter outside Latin-1 (the ḍ of the Sicilian lines, a curly quote) makes the browser keep the text of the whole bundle at two bytes a character, 17 MB instead of 8,
// for as long as the page is open. charset 'ascii' escapes every string and template; esbuild leaves regular expressions as they are, and those are escaped here.
function plainAscii(bytes) {
  return Buffer.from(Buffer.from(bytes).toString('utf8').replace(/(\\*)([^\x00-\x7f])/g, (m, slashes, c) => {
    if (slashes.length % 2) throw new Error('a backslash before ' + c + ' in the bundle: write it as an escape in the source');
    return slashes + '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  }));
}

const t0 = Date.now();
const res = await esbuild.build({
  stdin: { contents: entrySrc, resolveDir: ROOT, sourcefile: 'entry.js' },
  ...HYPOT,
  bundle: true, format: 'esm', platform: 'browser', target: ['chrome90', 'safari15', 'firefox90'],
  minify: flag('minify', 'true') !== 'false', treeShaking: true, legalComments: 'external', charset: 'ascii',
  sourcemap: DIAG_SOURCEMAP ? 'external' : false, sourcesContent: !!DIAG_SOURCEMAP,
  splitting: SPLIT, chunkNames: 'chunks/[name]-[hash]',
  nodePaths: [...(flag('nodes', '') ? [path.resolve(flag('nodes', ''))] : []), path.join(HERE, 'node_modules')],   // --nodes=<dir>: try another three.js version
  define: {
    'Math.hypot': 'pdHypot',
    __PD_DETAIL__: detailFile, __PD_GRAIN__: grainFile, __PD_BASOLE__: basoleFile,
    __PD_GARAGE_SHEET__: garageFile,
    __PD_PREVIEW_TRACKS__: JSON.stringify(previewTracks.length ? previewTracks : null),
    __PD_FIELD__: JSON.stringify(FIELD), __PD_ATLAS__: atlasFile, __PD_OUTLINES__: outlinesFile, __PD_SCRUB__: scrubFile, __PD_PROD__: 'true', __PD_WORKER__: JSON.stringify('./' + workerName), __PD_CAR_WORKER__: JSON.stringify('./' + carName), __PD_ONLINE__: flag('online', true) !== 'false' ? 'true' : 'false', __PD_PLAYLOG_URL__: JSON.stringify(PLAYLOG), __PD_PLAYLOG_TEST__: flag('playlog', '') ? 'true' : 'false' }, entryNames: SPLIT ? 'app.[hash]' : 'app', outdir: path.join(OUT, 'js'), metafile: true, write: false, logLevel: 'warning',
  plugins: [plugin],
});
const jsOut = path.join(OUT, 'js');
const appJs = res.outputFiles.find(f => /[\\/]app(?:\.[^\\/]+|-\w+)\.js$/.test(f.path) || path.basename(f.path) === 'app.js');
if (!appJs) throw new Error('esbuild output did not contain the app entry bundle');
let appName;
if (SPLIT) {
  // Diagnostic experiment only. Preserve esbuild's relative chunk graph and
  // generated paths so the module imports in the app keep resolving.
  for (const f of res.outputFiles) {
    const rel = path.relative(jsOut, f.path), dest = path.join(jsOut, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const body = DIAG_SOURCEMAP && f.path === appJs.path ? Buffer.concat([f.contents, Buffer.from(`\n//# sourceMappingURL=${path.basename(f.path)}.map\n`)]) : f.contents;
    fs.writeFileSync(dest, body);
  }
  appName = path.relative(jsOut, appJs.path).split(path.sep).join('/');
} else {
  for (const f of res.outputFiles) {
    if (f.path === appJs.path) continue;
    const rel = path.relative(jsOut, f.path), dest = path.join(jsOut, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, f.contents);
  }
  // Diagnostic source maps are external and opt-in; the default build retains
  // the existing bundle content and path.
  const appContents = DIAG_SOURCEMAP
    ? Buffer.concat([appJs.contents, Buffer.from('\n//# sourceMappingURL=app.js.map\n')])
    : plainAscii(appJs.contents);
  appName = `app.${hash(appContents)}.js`;
  fs.writeFileSync(path.join(jsOut, appName), appContents);
}
if (flag('meta', false)) fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(res.metafile));
const appOutputFiles = res.outputFiles.filter(f => f.path.endsWith('.js'));
const appRaw = SPLIT ? appOutputFiles.reduce((n, f) => n + f.contents.length, 0) : appJs.contents.length;
const appGzip = SPLIT ? appOutputFiles.reduce((n, f) => n + zlib.gzipSync(f.contents, { level: 6 }).length, 0) : zlib.gzipSync(appJs.contents, { level: 9 }).length;
console.log(`bundle ${appName}${SPLIT ? ` (+${appOutputFiles.length - 1} chunks)` : ''}: ${kb(appRaw)} raw, ${kb(appGzip)} gzip${SPLIT ? ' (sum of per-file gzip)' : ''} (${Date.now() - t0} ms)`);
if (flag('meta', false)) {
  const byInput = new Map(); let threeEmitted = 0, appEmitted = 0;
  const isThree = file => /(^|[\\/])node_modules[\\/]three([\\/]|$)/i.test(file);
  for (const [output, info] of Object.entries(res.metafile.outputs)) {
    if (!output.endsWith('.js')) continue;
    for (const [file, use] of Object.entries(info.inputs || {})) {
      const old = byInput.get(file) || { file, rawSourceBytes: res.metafile.inputs[file]?.bytes || 0, emittedBytes: 0 };
      old.emittedBytes += use.bytesInOutput || 0; byInput.set(file, old);
      if (isThree(file)) threeEmitted += use.bytesInOutput || 0; else appEmitted += use.bytesInOutput || 0;
    }
  }
  const codeEmitted = threeEmitted + appEmitted, gzipTotal = appOutputFiles.reduce((n, f) => n + zlib.gzipSync(f.contents, { level: 6 }).length, 0);
  const threeShare = codeEmitted ? threeEmitted / codeEmitted : 0;
  const sizeReport = {
    format: 'pdpe-esbuild-size-v1', root: ROOT, split: SPLIT, diagnosticSourceMap: DIAG_SOURCEMAP,
    appOutputs: appOutputFiles.map(f => ({ file: path.relative(jsOut, f.path).split(path.sep).join('/'), rawBytes: f.contents.length, gzipBytes: zlib.gzipSync(f.contents, { level: 6 }).length })),
    total: { emittedRawBytes: appRaw, gzipBytes: gzipTotal },
    groups: {
      three: { rawSourceBytes: Object.entries(res.metafile.inputs).filter(([f]) => isThree(f)).reduce((n, [, v]) => n + v.bytes, 0), emittedBytes: threeEmitted, gzipContributionEstimateBytes: Math.round(gzipTotal * threeShare) },
      applicationAndOther: { rawSourceBytes: Object.entries(res.metafile.inputs).filter(([f]) => !isThree(f)).reduce((n, [, v]) => n + v.bytes, 0), emittedBytes: appEmitted, gzipContributionEstimateBytes: Math.max(0, gzipTotal - Math.round(gzipTotal * threeShare)) },
    },
    modules: [...byInput.values()].sort((a, b) => b.emittedBytes - a.emittedBytes).slice(0, 100).map(m => ({ ...m, gzipContributionEstimateBytes: codeEmitted ? Math.round(gzipTotal * m.emittedBytes / codeEmitted) : 0 })),
    gzipAllocation: 'The total is compressed exactly per emitted JS file at gzip level 6. Per-group and per-module gzip values are estimates allocated by emitted-byte share; compression is not additive across modules.',
  };
  fs.writeFileSync(path.join(OUT, 'bundle-size.json'), JSON.stringify(sizeReport, null, 2));
  console.log(`  Three.js emitted ${kb(threeEmitted)} raw (~${kb(sizeReport.groups.three.gzipContributionEstimateBytes)} gzip estimated); app/other ${kb(appEmitted)} raw (~${kb(sizeReport.groups.applicationAndOther.gzipContributionEstimateBytes)} gzip estimated)`);
}

// ---------- 3. CSS (inlined into index.html) ----------
const cssEntry = `@import ${JSON.stringify(path.join(ROOT, 'src/mobile.css'))};\n@import ${JSON.stringify(path.join(ROOT, 'src/ui.css'))};\n`;
const cssRes = await esbuild.build({
  stdin: { contents: cssEntry, resolveDir: ROOT, loader: 'css' }, bundle: true, minify: true, write: false, logLevel: 'warning',
  outdir: OUT, loader: { '.woff2': 'file' }, assetNames: 'assets/ui/fonts/[name]-[hash]', target: ['chrome90', 'safari15'],
});
let css = '';
for (const f of cssRes.outputFiles) {
  if (f.path.endsWith('.css')) css = f.text;
  else { fs.mkdirSync(path.dirname(f.path), { recursive: true }); fs.writeFileSync(f.path, f.contents); }
}

// ---------- 4. index.html ----------
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const mustReplace = (re, to, what) => { if (!re.test(html)) throw new Error('index.html changed: cannot find ' + what + ' (update tools/build/build.mjs)'); html = html.replace(re, to); };
html = html.replace(/<link rel="stylesheet" href="src\/(mobile|ui)\.css">\s*/g, '');
mustReplace(/<\/style>/, `</style>\n<style>${css}</style>`, 'the inline <style> block');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '');
if (DATA_MODE === 'bin') html = html.replace(/<script src="(palermo|props|context)-data\.js"><\/script>\s*/g, '');
mustReplace(/<script type="module" src="src\/main\.js"><\/script>/, '', 'the main.js module script');
html = html.replace(/<link rel="preload" as="font"[^>]*>\s*/g, '');   // index.html preloads the first screen's fonts by their source names: the hashed ones below replace them
const fontPre = [...css.matchAll(/url\("?([^)"]*(?:mr-dafoe|racing-sans-one|barlow)[^)"]*\.woff2)"?\)/g)].map(m => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${m[1].replace(/^\.\//, '')}">`); // title fonts and the Barlow faces of the loading tips: fetch them with the HTML, not after the CSS is parsed
const preloads = [...fontPre, `<link rel="modulepreload" href="js/${appName}">`, ...dataBlobs.filter(b => !b.late).map(b => `<link rel="preload" as="fetch" crossorigin href="${b.file}">`)];
html = html.replace('<link rel="manifest"', preloads.join('\n') + '\n<link rel="manifest"');
html = html.replace('</body>', `<script type="module" src="js/${appName}"></script>\n</body>`);
// the loading tips (src/loading-tips.js): a classic deferred script with no imports that runs before the bundle has arrived, so it is a small file of its own, minified, hashed
const tipsMin = esbuild.transformSync(fs.readFileSync(path.join(ROOT, 'src/loading-tips.js'), 'utf8'), { minify: true, target: ['chrome90', 'safari15'], define: { __PD_CAR_WORKER__: JSON.stringify('js/' + carName), __PD_STAGING__: String(STG) } }).code, tipsName = `tips.${hash(Buffer.from(tipsMin))}.js`;
fs.writeFileSync(path.join(OUT, 'js', tipsName), tipsMin);
mustReplace(/<script src="src\/loading-tips\.js" defer><\/script>/, `<script src="js/${tipsName}" defer></script>`, 'the loading tips script');
// minify the inline splash script
html = html.replace(/<script>([\s\S]*?)<\/script>/, (m, code) => `<script>${esbuild.transformSync(code, { minify: true }).code.trim()}</script>`);
html = html.replace(/\n\s*\n+/g, '\n');
// release id (src/services/version.js): the page carries it, version.json says what is live; any change to the page, the bundle or the data names changes it
const version = hash(Buffer.from(html));
// the version players see: VERSION at the repo root (major.minor, bumped by hand) plus the deploy number from GitHub Actions; "dev" for a local build
const versionName = `${fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim()}.${process.env.GITHUB_RUN_NUMBER || 'dev'}`;
mustReplace(/<head>/, `<head>\n<meta name="pd-version" content="${version}" data-name="${versionName}">`, 'the <head> tag');
// Content-Security-Policy as a <meta> (GitHub Pages cannot send headers): the published page runs only its own bundle (no inline script, no eval), takes images, audio and fonts from itself
// (plus data: and blob: pictures), and may talk to itself. Style is 'unsafe-inline' because the modules add their own <style> blocks.
// Checked on the built site: title, play, Garage, a race event and the credits raise no violation. The dev tree has no policy. If a new feature loads something from elsewhere, widen it here.
// The multiplayer client (docs/ONLINE.md) talks to one host, the relay in src/online/relay-url.js: the socket (wss) and the one GET /status it asks after a failed connect (https, named too so that it never depends on a browser matching wss to https). Its origin is added only when that constant is set, so with it empty the policy allows no relay at all. --test-relay also allows a relay on this machine (tools/online), for a build that is only run in tests.
// The play log (src/services/playlog.js) needs its one service host, the origin of PLAYLOG_URL (src/services/playlog-url.js): added only when that constant is set, so with it empty the policy allows no extra host.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:" + (MUSIC_BASE ? ' ' + new URL(MUSIC_BASE).origin : '') + "; font-src 'self'; connect-src 'self'" + (flag('online', true) !== 'false' && RELAY ? ' ' + new URL(RELAY).origin + ' https://' + new URL(RELAY).host : '') + (flag('test-relay', false) ? ' ws://127.0.0.1:* ws://localhost:* http://127.0.0.1:* http://localhost:*' : '') + (FIELD && FIELD !== PLAYLOG ? ' ' + new URL(FIELD).origin : '') + (PLAYLOG ? ' ' + new URL(PLAYLOG).origin : '') + "; object-src 'none'; base-uri 'self'; form-action 'none'; worker-src 'self'";
mustReplace(/<head>/, `<head>\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`, 'the <head> tag (policy)');
if (STG) mustReplace(/<title>/, '<title>STG · ', 'the <title> tag');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ v: version, name: versionName }));

// ---------- 5. static files ----------
const SKIP_DIR = new Set(['cover-src', '_test', 'node_modules']);
const SKIP_FILE = /(\.(md|cjs|mjs|sh|html|py|js)$|^cover-portrait\.png$|^contact-sheet)/;   // .js under assets/ is bundled, not served
function copyTree(src, dst) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) copyTree(s, d); }
    else if (MUSIC_BASE && path.basename(src) === 'music' && /\.(m4a|mp3|opus|ogg)$/.test(e.name)) continue;   // served from the bucket (src/audio/music-url.js)
    else if (!SKIP_FILE.test(e.name) || e.name === 'CREDITS.md') { fs.mkdirSync(dst, { recursive: true }); fs.copyFileSync(s, d); }
  }
}
copyTree(path.join(ROOT, 'assets'), path.join(OUT, 'assets'));
for (const file of previewTracks) {
  fs.copyFileSync(path.join(previewDir, file), path.join(OUT, 'assets/music', file));
}
await driverPages(path.join(OUT, 'assets/peds/lpc/driver'), hash);
{ // the walls' places, baked again from this tree every build (tools/bake/walls.mjs, about a second), so a stale bake never ships
  const { bakeWalls } = await import(pathToFileURL(path.join(ROOT, 'tools/bake/walls.mjs')).href);
  const r = await bakeWalls(ROOT, path.join(OUT, 'assets/world/walls.json'));
  console.log(`walls baked: ${r.tiles} tiles, ${r.changed} with a wall moved, left out or lowered`);
}
fs.copyFileSync(path.join(ROOT, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));
// the files a search engine asks for at the site root
for (const f of ['favicon.ico', 'robots.txt', 'sitemap.xml']) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
if (STG) {   // staging: nothing to index (Cloudflare serves _headers as rules, never as a file)
  fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  fs.rmSync(path.join(OUT, 'sitemap.xml'));
  fs.writeFileSync(path.join(OUT, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow\n/js/*\n  Cache-Control: public, max-age=31536000, immutable\n/data/*\n  Cache-Control: public, max-age=31536000, immutable\n');
}
// the static content pages (stampa, monumenti, radio, come-si-gioca, novita): plain HTML with their own images and the PDF, one stylesheet in assets/ui/pagine.css. They never load the game.
for (const dir of ['stampa', 'monumenti', 'radio', 'come-si-gioca', 'novita']) fs.cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true, filter: s => !path.basename(s).startsWith('.') });
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
if (DATA_MODE === 'raw') for (const f of ['palermo-data.js', 'props-data.js', 'context-data.js']) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));

// ---------- report ----------
let total = 0, totalGz = 0, n = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const b = fs.readFileSync(p); n++; total += b.length; totalGz += /\.(js|css|json|html|bin|svg|md|webmanifest)$/.test(p) ? zlib.gzipSync(b, { level: 6 }).length : b.length; } } })(OUT);
console.log(`dist: ${n} files, ${kb(total)} raw, ~${kb(totalGz)} on the wire (gzip 6 for text types), data=${DATA_MODE}`);

// ---------- swap into place ----------
const OLD = FINAL + '.old';
fs.rmSync(OLD, { recursive: true, force: true });
if (fs.existsSync(FINAL)) fs.renameSync(FINAL, OLD);
fs.renameSync(OUT, FINAL);
fs.rmSync(OLD, { recursive: true, force: true });

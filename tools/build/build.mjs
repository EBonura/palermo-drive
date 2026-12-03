// Production build for Palermo Drive: node tools/build/build.mjs  (or: cd tools/build && npm run build)
//
// Reads the unmodified source tree (index.html, src/, assets/, the baked data files) and writes dist/:
//   - Menu First split ES module bundles (lightweight startup shell + lazy app/feature chunks + three.js), hashed names
//   - index.html with critical CSS inlined and lazy feature stylesheets (garage, runtime, online) emitted separately
//   - the baked data converted to compact binary blobs (see codec.mjs) unless --data=raw
//   - the other runtime assets copied (tooling and source-only files skipped)
// The development tree and its import map / dev server are never touched.
//
// Flags: --data=bin|raw (default bin)   --no-prune (keep every context building)   --simplify=0.06 (metres, 0 = off)   --out=dist   --minify=false (readable bundle for profiling)   --sourcemap (diagnostic-only external source map for the app bundle)   --online=false (leave out the multiplayer client)   --test-relay (let the page policy reach a relay on localhost, for tools/online)   --src=<project dir>
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildDataBlobs } from './data.mjs';
import endpoints from '../../assets/online/endpoints.json' with { type: 'json' };
import { MUSIC_BASE } from '../../src/music-url.js';   // the music in a bucket: left out of the site, allowed by the policy

const HERE = path.dirname(fileURLToPath(import.meta.url));
const flag = (k, d) => { const a = process.argv.find(x => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const ROOT = path.resolve(flag('src', path.resolve(HERE, '../..')));   // --src=<dir> builds another checkout of the project
const DATA_MODE = flag('data', 'bin');
const SMAP = flag('sourcemap', false);
const DIAG_SOURCEMAP = SMAP === true || SMAP === 'true' || SMAP === 'external';
const MENU_FIRST = DATA_MODE === 'bin';
const SPLIT = MENU_FIRST || flag('split', false) === true || flag('split', false) === 'true';
// the play log (src/playlog.js): the address in assets/online/endpoints.json, or --playlog=<url> for a local test build (which also lets it send from the test addresses and automated browsers)
const { relay: RELAY_URL } = endpoints;
const PLAYLOG = flag('playlog', '') || endpoints.playLog;
const OUT = path.resolve(ROOT, flag('out', 'dist'));
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const kb = n => (n / 1024).toFixed(1) + ' KB';

if (fs.existsSync(path.join(ROOT, 'assets', 'definitions')) ||
    fs.existsSync(path.join(ROOT, 'src', 'engine', 'assets', 'compiled.js'))) {
  const started = performance.now();
  const checkoutCompiler = path.join(ROOT, 'tools', 'build', 'assets.mjs');
  const { syncAssetModule } = await import(fs.existsSync(checkoutCompiler) ? pathToFileURL(checkoutCompiler).href : './assets.mjs');
  const assets = syncAssetModule(ROOT, { check: true });
  console.log(`assets: ${assets.count} definitions, ${assets.sourceBytes} B source, ${assets.compiledBytes} B module (${(performance.now() - started).toFixed(1)} ms)`);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });

// ---------- 1. data ----------
let dataBlobs = [], hasTiles = false;   // blobs are decoded (runtime/loader.js) before the game modules run
if (DATA_MODE === 'bin') {
  const simp = flag('simplify', '0.06');
  ({ blobs: dataBlobs, tiles: hasTiles } = await buildDataBlobs({ ROOT, OUT, hash, prune: !flag('no-prune', false), simplify: +simp, log: console.log }));
}

// ---------- 1b. CSS (split into critical inline + lazy feature sheets for Menu First) ----------
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const stylesheet = /<link rel="stylesheet" href="(src\/[^"\r\n]+\.css)">\s*/g;
const styleFiles = [...html.matchAll(stylesheet)].map(([, file]) => path.join(ROOT, file));
if (!styleFiles.length) throw new Error('index.html must link the game stylesheets');
async function bundleCss(files) {
  const contents = files.map(file => `@import ${JSON.stringify(file)};`).join('\n');
  const out = await esbuild.build({
    stdin: { contents, resolveDir: ROOT, loader: 'css' }, bundle: true, minify: true, write: false, logLevel: 'warning',
    outdir: OUT, loader: { '.woff2': 'file' }, assetNames: 'assets/ui/fonts/[name]-[hash]', target: ['chrome90', 'safari15'],
  });
  let text = '';
  for (const f of out.outputFiles) {
    if (f.path.endsWith('.css')) text = f.text;
    else { fs.mkdirSync(path.dirname(f.path), { recursive: true }); fs.writeFileSync(f.path, f.contents); }
  }
  return text;
}
let css = '';
let featureCss = null;
if (MENU_FIRST) {
  const criticalFiles = ['entry.css', 'themes.css', 'foundation.css', 'shell.css', 'screens.css', 'components.css']
    .map(name => path.join(ROOT, 'src', 'styles', name));
  css = await bundleCss(criticalFiles);
  featureCss = {};
  const cssDir = path.join(OUT, 'css');
  fs.mkdirSync(cssDir, { recursive: true });
  const featureGroups = {
    garage: [path.join(ROOT, 'src', 'styles', 'garage.css')],
    runtime: [
      path.join(ROOT, 'src', 'mobile.css'),
      path.join(ROOT, 'src', 'styles', 'hud.css'),
      path.join(ROOT, 'src', 'styles', 'overlays.css'),
    ],
    online: [path.join(ROOT, 'src', 'styles', 'online.css')],
  };
  for (const [name, files] of Object.entries(featureGroups)) {
    const text = await bundleCss(files);
    const fileName = `${name}.${hash(Buffer.from(text))}.css`;
    fs.writeFileSync(path.join(cssDir, fileName), text);
    featureCss[name] = `css/${fileName}`;
  }
  console.log(`css split: critical ${kb(Buffer.byteLength(css))} inline; lazy ${Object.entries(featureCss).map(([k, v]) => `${k}=${kb(fs.statSync(path.join(OUT, v)).size)}`).join(', ')}`);
} else {
  css = await bundleCss(styleFiles);
}

// ---------- 2. JS bundle ----------
// The entry imports the data loader first (top-level await), then main.js, so window.PALERMO_DATA & co exist
// before core.js reads them. In raw mode the classic <script> data files are kept instead.
const mainModule = JSON.stringify(path.join(ROOT, 'src/main.js'));
// In split builds, a static dependency can evaluate from a shared chunk
// before the bundled loader has populated the globals.
const entrySrc = DATA_MODE === 'bin'
  ? `import 'pd-boot-data';\n${SPLIT ? `await import(${mainModule});` : `import ${mainModule};`}\n`
  : `import ${mainModule};\n`;

// Optional diagnostics are emitted as separate files next to the app bundle. The
// game imports them dynamically only for their query modes, so ordinary players
// never download them and the application bundle does not absorb the dashboard.
const sideFiles = {};
for (const side of ['bench', 'rec']) {
  // --src can build an archived checkout from before the diagnostics move.
  const entry = [path.join(ROOT, 'src', 'diagnostics', side + '.js'), path.join(ROOT, 'src', side + '.js')].find(file => fs.existsSync(file));
  if (!entry) continue;
  const code = esbuild.transformSync(fs.readFileSync(entry, 'utf8'), { minify: flag('minify', 'true') !== 'false', format: 'esm', target: ['chrome90', 'safari15', 'firefox90'], charset: 'utf8' }).code;
  sideFiles[side] = `${side}.${hash(Buffer.from(code))}.js`; fs.writeFileSync(path.join(OUT, 'js', sideFiles[side]), code);
}

// The work pool's worker (src/worker.js, src/work-pool.js) is a file of its own next to the bundle too: a module worker with the painters it runs bundled in, loaded only when a task first needs it. The bundle learns its hashed name from __PD_WORKER__.
const workerCode = esbuild.buildSync({ entryPoints: [path.join(ROOT, 'src/worker.js')], bundle: true, format: 'esm', platform: 'browser', target: ['chrome90', 'safari15', 'firefox90'], minify: flag('minify', 'true') !== 'false', charset: 'utf8', write: false, logLevel: 'warning' }).outputFiles[0].contents;
const workerName = `worker.${hash(Buffer.from(workerCode))}.js`; fs.writeFileSync(path.join(OUT, 'js', workerName), workerCode);

const plugin = {
  name: 'pd',
  setup(b) {
    b.onResolve({ filter: /\/(bench|rec)\.js$/ }, a => a.kind === 'dynamic-import' && sideFiles[path.basename(a.path, '.js')] ? { path: './' + sideFiles[path.basename(a.path, '.js')], external: true } : null);
    b.onResolve({ filter: /^pd-game-app$/ }, () => ({ path: 'pd-game-app', namespace: 'pd-entry' }));
    b.onLoad({ filter: /.*/, namespace: 'pd-entry' }, () => ({ contents: entrySrc, resolveDir: ROOT, loader: 'js' }));
    b.onResolve({ filter: /^pd-tile-shim$/ }, () => ({ path: 'pd-tile-shim', namespace: 'pd-tile-shim' }));
    b.onLoad({ filter: /.*/, namespace: 'pd-tile-shim' }, () => ({
      contents: `export { installTileShim } from ${JSON.stringify(path.join(HERE, 'runtime/loader.js'))};\n`,
      resolveDir: ROOT, loader: 'js',
    }));
    b.onResolve({ filter: /^pd-boot-data$/ }, () => ({ path: 'pd-boot-data', namespace: 'pd' }));
    b.onLoad({ filter: /.*/, namespace: 'pd' }, () => ({
      contents: `import { loadBlobs } from ${JSON.stringify(path.join(HERE, 'runtime/loader.js'))};\n` +
        `await loadBlobs(new URL('../', import.meta.url).href, ${JSON.stringify(dataBlobs)}, { tiles: ${hasTiles} });\n`,
      resolveDir: ROOT, loader: 'js',
    }));
    // The binary build uses the decoded bus data instead of bundling a second copy.
    b.onResolve({ filter: /bus-routes\.(?:json|js)$/ }, a => DATA_MODE === 'bin' ? { path: path.resolve(a.resolveDir, a.path), namespace: 'pd-bus' } : null);
    b.onLoad({ filter: /\.json$/, namespace: 'pd-bus' }, () => ({ contents: 'export default window.PD_BUS_ROUTES;', loader: 'js' }));
    b.onLoad({ filter: /\.js$/, namespace: 'pd-bus' }, () => ({ contents: 'const B = window.PD_BUS_ROUTES; export const BUS_ROUTES = B.BUS_ROUTES, BUS_STOPS = B.BUS_STOPS;', loader: 'js' }));
  },
};

const t0 = Date.now();
const res = await esbuild.build({
  ...(MENU_FIRST
    ? { entryPoints: { app: 'pd-game-app', startup: path.join(ROOT, 'src/ui/startup-menu.js') } }
    : { stdin: { contents: entrySrc, resolveDir: ROOT, sourcefile: 'entry.js' } }),
  bundle: true, format: 'esm', platform: 'browser', target: ['chrome90', 'safari15', 'firefox90'],
  minify: flag('minify', 'true') !== 'false', treeShaking: true, legalComments: 'external', charset: 'utf8',
  sourcemap: DIAG_SOURCEMAP ? 'external' : false, sourcesContent: !!DIAG_SOURCEMAP,
  // Keep the entry and chunks at the same URL depth for import.meta.url assets and workers.
  splitting: SPLIT, chunkNames: 'chunk-[name]-[hash]',
  nodePaths: [...(flag('nodes', '') ? [path.resolve(flag('nodes', ''))] : []), path.join(HERE, 'node_modules')],   // --nodes=<dir>: try another three.js version
  define: { __PD_PROD__: 'true', __PD_WORKER__: JSON.stringify('./' + workerName), __PD_ONLINE__: flag('online', true) !== 'false' ? 'true' : 'false', __PD_PLAYLOG_URL__: JSON.stringify(PLAYLOG), __PD_PLAYLOG_TEST__: flag('playlog', '') ? 'true' : 'false', __PD_CSS__: JSON.stringify(featureCss), __PD_TILES__: hasTiles ? 'true' : 'false' }, entryNames: MENU_FIRST ? '[name].[hash]' : SPLIT ? 'app.[hash]' : 'app', outdir: path.join(OUT, 'js'), metafile: true, write: false, logLevel: 'warning',
  plugins: [plugin],
});
const jsOut = path.join(OUT, 'js');
const appJs = res.outputFiles.find(f => /^app(?:[.-].+)?\.js$/.test(path.basename(f.path)));
if (!appJs) throw new Error('esbuild output did not contain the app entry bundle');
let appName;
if (SPLIT) {
  // Preserve esbuild's relative chunk graph and generated paths.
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
    : appJs.contents;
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

// ---------- 3. index.html ----------
const mustReplace = (re, to, what) => { if (!re.test(html)) throw new Error('index.html changed: cannot find ' + what + ' (update tools/build/build.mjs)'); html = html.replace(re, to); };
let inlinedStyle = false;
html = html.replace(stylesheet, () => {
  if (inlinedStyle) return '';
  inlinedStyle = true;
  return `<style>${css}</style>\n`;
});
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '');
if (DATA_MODE === 'bin') html = html.replace(/<script src="(palermo|props|context)-data\.js"><\/script>\s*/g, '');
mustReplace(/<script type="module" src="src\/main\.js"><\/script>/, '', 'the main.js module script');
html = html.replace(/<link rel="preload" as="font"[^>]*>\s*/g, '');   // index.html preloads the first screen's fonts by their source names: the hashed ones below replace them
const fontPre = [...css.matchAll(/url\("?([^)"]*(?:mr-dafoe|racing-sans-one|barlow)[^)"]*\.woff2)"?\)/g)].map(m => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${m[1].replace(/^\.\//, '')}">`); // title fonts and the Barlow faces of the loading tips: fetch them with the HTML, not after the CSS is parsed
const binaryPreloads = dataBlobs.filter(b => !b.late).map(b => `<link rel="preload" as="fetch" crossorigin href="${b.file}">`);
const preloads = MENU_FIRST ? [] : [...fontPre, `<link rel="modulepreload" href="js/${appName}">`, ...binaryPreloads];
html = html.replace('<link rel="manifest"', preloads.join('\n') + '\n<link rel="manifest"');
// the loading tips (src/loading-tips.js): a classic deferred script with no imports that runs before the bundle has arrived, so it is a small file of its own, minified, hashed
const tipsMin = esbuild.transformSync(fs.readFileSync(path.join(ROOT, 'src/loading-tips.js'), 'utf8'), { minify: true, target: ['chrome90', 'safari15'] }).code, tipsName = `tips.${hash(Buffer.from(tipsMin))}.js`;
fs.writeFileSync(path.join(OUT, 'js', tipsName), tipsMin);
mustReplace(/<script src="src\/loading-tips\.js" defer><\/script>/, MENU_FIRST ? '' : `<script src="js/${tipsName}" defer></script>`, 'the loading tips script');
let pageScript = `<script type="module" src="js/${appName}"></script>`;
if (MENU_FIRST) {
  const name = path.basename(res.outputFiles.find(file => /^startup\..+\.js$/.test(path.basename(file.path))).path);
  // Preload app, main chunk, and their static shared chunks in parallel with core.bin once the player starts a game.
  const outKeys = Object.keys(res.metafile.outputs);
  const appMetaKey = outKeys.find(k => path.basename(k) === appName);
  const preloadChunks = new Set([appName]);
  const visited = new Set();
  const collectStatic = key => {
    if (!key || visited.has(key)) return;
    visited.add(key);
    const info = res.metafile.outputs[key];
    if (!info) return;
    for (const imp of info.imports || []) {
      const base = path.basename(imp.path);
      if (imp.kind === 'import-statement' || (key === appMetaKey && /^chunk-main-/.test(base))) {
        preloadChunks.add(base);
        collectStatic(imp.path);
      }
    }
  };
  collectStatic(appMetaKey);
  const jsPreloads = [...preloadChunks].map(f => `<link rel="modulepreload" href="js/${f}">`).join('');
  pageScript = `<template id="pd-game-preloads">${binaryPreloads.join('')}${jsPreloads}</template>\n<script type="module" src="js/${name}" data-game-entry="js/${appName}" data-loading-tips="js/${tipsName}"></script>`;
}
html = html.replace('</body>', `${pageScript}\n</body>`);
// minify the inline splash script
html = html.replace(/<script>([\s\S]*?)<\/script>/, (m, code) => `<script>${esbuild.transformSync(code, { minify: true }).code.trim()}</script>`);
html = html.replace(/\n\s*\n+/g, '\n');
// release id (src/version.js): the page carries it, version.json says what is live; any change to the page, the bundle or the data names changes it
const version = hash(Buffer.from(html));
// the version players see: VERSION at the repo root (major.minor, bumped by hand) plus the deploy number from GitHub Actions; "dev" for a local build
const versionName = `${fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim()}.${process.env.GITHUB_RUN_NUMBER || 'dev'}`;
mustReplace(/<head>/, `<head>\n<meta name="pd-version" content="${version}" data-name="${versionName}">`, 'the <head> tag');
// Content-Security-Policy as a <meta> (GitHub Pages cannot send headers): the published page runs only its own bundle (no inline script, no eval), takes images, audio and fonts from itself
// (plus data: and blob: pictures), and may talk to itself. Style is 'unsafe-inline' because the modules add their own <style> blocks.
// Checked on the built site: title, play, Garage, a race event and the credits raise no violation. The dev tree has no policy. If a new feature loads something from elsewhere, widen it here. Note Three.js r187 KTX2Loader spawns a blob: worker running Emscripten embind (requires blob: + 'unsafe-eval' + 'wasm-unsafe-eval').
// The multiplayer client (docs/ONLINE.md) talks to one host, the relay in assets/online/endpoints.json: the socket (wss) and the one GET /status it asks after a failed connect (https, named too so that it never depends on a browser matching wss to https). Its origin is added only when that constant is set, so with it empty the policy allows no relay at all. --test-relay also allows a relay on this machine (tools/online), for a build that is only run in tests.
// The play log (src/playlog.js) needs its one service host, the origin of playLog in assets/online/endpoints.json: added only when that constant is set, so with it empty the policy allows no extra host.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:" + (MUSIC_BASE ? ' ' + new URL(MUSIC_BASE).origin : '') + "; font-src 'self'; connect-src 'self'" + (flag('online', true) !== 'false' && RELAY_URL ? ' ' + new URL(RELAY_URL).origin + ' https://' + new URL(RELAY_URL).host : '') + (flag('test-relay', false) ? ' ws://127.0.0.1:* ws://localhost:* http://127.0.0.1:* http://localhost:*' : '') + (PLAYLOG ? ' ' + new URL(PLAYLOG).origin : '') + "; object-src 'none'; base-uri 'self'; form-action 'none'; worker-src 'self' blob:";
mustReplace(/<head>/, `<head>\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`, 'the <head> tag (policy)');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ v: version, name: versionName }));

// ---------- 5. static files ----------
const SKIP_DIR = new Set(['cover-src', '_test', 'node_modules']);
const SKIP_FILE = /(\.(md|cjs|mjs|sh|html|py|js)$|^cover-portrait\.png$|^contact-sheet)/;   // .js under assets/ is bundled, not served
function copyTree(src, dst, assetRoot = false) {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name) && !(assetRoot && e.name === 'definitions')) copyTree(s, d); }
    else if (MUSIC_BASE && path.basename(src) === 'music' && /\.(m4a|mp3|opus|ogg)$/.test(e.name)) continue;   // served from the bucket (src/music-url.js)
    else if (!SKIP_FILE.test(e.name) || e.name === 'CREDITS.md') { fs.mkdirSync(dst, { recursive: true }); fs.copyFileSync(s, d); }
  }
}
copyTree(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), true);
fs.copyFileSync(path.join(ROOT, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));
// the files a search engine asks for at the site root
for (const f of ['favicon.ico', 'robots.txt', 'sitemap.xml']) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
// the static content pages (stampa, monumenti, radio, come-si-gioca, novita): plain HTML with their own images and the PDF, one stylesheet in assets/ui/pagine.css. They never load the game.
for (const dir of ['stampa', 'monumenti', 'radio', 'come-si-gioca', 'novita']) fs.cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true, filter: s => !path.basename(s).startsWith('.') });
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
// Copy active runtime baking assets only (vegetation-lod.pdp, active KTX2 arrays, and lazy Basis transcoder);
// pass --baking-all to also include opt-in/diagnostic fallback assets. Never include offline encoders (libktx, lab.html, quant-proto).
const BAKING_SRC = path.join(ROOT, 'tools/baking/out');
if (fs.existsSync(BAKING_SRC)) {
  const BAKING_FILES = [
    'pack-proto/vegetation-lod.pdp',
    'ktx2/wall_array_13.etc1s.ktx2',
    'ktx2/buildings_atlas_239.uastc.ktx2',
  ];
  if (flag('baking-all', false)) {
    BAKING_FILES.push(
      'unified-manifest.json',
      'ktx2/wall_array_13.uastc.ktx2',
      'ktx2/buildings_atlas_239.etc1s.ktx2',
      'bollard.pdg', 'bench.pdg', 'bin_big.pdg', 'busstop.pdg',
      'ficus.pdg', 'palm_date_a.pdg', 'pine.pdg', 'orange.pdg', 'shrub.pdg',
      'pack-proto/props.pdp', 'pack-proto/vegetation.pdp',
      'colliders/colliders.json',
      ...['ficus', 'palm_date_a', 'palm_date_b', 'pine', 'pine_b', 'holm'].flatMap(s => [`lod-proto/${s}.lod2.pdg`, `lod-proto/${s}.lod3.pdg`]),
      ...['w', 'c', 't', 'r'].map(k => `wall-textures/wall_${k}.pdt`),
    );
  }
  for (const rel of BAKING_FILES) {
    const srcFile = path.join(BAKING_SRC, rel);
    if (!fs.existsSync(srcFile)) continue;
    const dstFile = path.join(OUT, 'baking', rel);
    fs.mkdirSync(path.dirname(dstFile), { recursive: true });
    fs.copyFileSync(srcFile, dstFile);
  }
}
const BASIS_SRC = path.join(HERE, 'node_modules/three/examples/jsm/libs/basis');
if (fs.existsSync(BASIS_SRC)) {
  for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
    const srcFile = path.join(BASIS_SRC, f);
    if (!fs.existsSync(srcFile)) continue;
    const dstFile = path.join(OUT, 'baking/basis', f);
    fs.mkdirSync(path.dirname(dstFile), { recursive: true });
    fs.copyFileSync(srcFile, dstFile);
  }
}
if (DATA_MODE === 'raw') for (const f of ['palermo-data.js', 'props-data.js', 'context-data.js']) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));

// ---------- report ----------
let total = 0, totalGz = 0, n = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const b = fs.readFileSync(p); n++; total += b.length; totalGz += /\.(js|css|json|html|bin|svg|md|webmanifest|pdg|pdp|pdt)$/.test(p) ? zlib.gzipSync(b, { level: 6 }).length : b.length; } } })(OUT);
console.log(`dist: ${n} files, ${kb(total)} raw, ~${kb(totalGz)} on the wire (gzip 6 for text types), data=${DATA_MODE}`);

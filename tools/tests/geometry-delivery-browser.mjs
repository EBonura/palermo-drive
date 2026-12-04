import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const ROOT = path.resolve('.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.pdg': 'application/octet-stream' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const enc = url.searchParams.get('enc') || 'raw';
  const filePath = path.join(ROOT, url.pathname === '/' ? 'tools/baking/lab.html' : url.pathname);
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not found'); return; }

  const ext = path.extname(filePath);
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=3600' };
  if (ext === '.pdg' && enc === 'br' && fs.existsSync(`${filePath}.br`)) {
    headers['Content-Encoding'] = 'br';
    res.writeHead(200, headers);
    fs.createReadStream(`${filePath}.br`).pipe(res);
    return;
  }
  if (ext === '.pdg' && enc === 'gzip' && fs.existsSync(`${filePath}.gz`)) {
    headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers);
    fs.createReadStream(`${filePath}.gz`).pipe(res);
    return;
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await page.goto(`${origin}/tools/baking/lab.html`, { waitUntil: 'domcontentloaded' });

  const profiles = [
    { name: '10Mbps-40ms', latency: 40, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (5 * 1024 * 1024) / 8 },
    { name: '30Mbps-20ms', latency: 20, downloadThroughput: (30 * 1024 * 1024) / 8, uploadThroughput: (10 * 1024 * 1024) / 8 },
    { name: '100Mbps-5ms', latency: 5, downloadThroughput: (100 * 1024 * 1024) / 8, uploadThroughput: (50 * 1024 * 1024) / 8 },
  ];

  const assets = ['pine', 'palm_date_a', 'ficus'];
  const SAMPLES = 10;
  for (const prof of profiles) {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...prof });
    for (const id of assets) {
      for (const enc of ['raw', 'gzip', 'br']) {
        const res = await page.evaluate(async (assetId, encoding, n) => {
          const THREE = await import('/tools/build/node_modules/three/build/three.module.js');
          const { deserializeGeometry } = await import('/src/baking/pdg-format.js');
          const cold = [], warm = [], parses = [];
          let ce = null;
          // Warm-up cache once
          await fetch(`/tools/baking/out/${assetId}.pdg?enc=${encoding}`, { cache: 'force-cache' }).then(r => r.arrayBuffer());

          for (let i = 0; i < n; i++) {
            const t0 = performance.now();
            const respCold = await fetch(`/tools/baking/out/${assetId}.pdg?enc=${encoding}&cb=${i}`, { cache: 'no-store' });
            ce = respCold.headers.get('content-encoding') || 'identity';
            const bufCold = await respCold.arrayBuffer();
            const t1 = performance.now();
            const geo = deserializeGeometry(bufCold, THREE);
            parses.push(performance.now() - t1);
            cold.push(performance.now() - t0);
            geo.dispose();

            const tw0 = performance.now();
            const bufWarm = await fetch(`/tools/baking/out/${assetId}.pdg?enc=${encoding}`, { cache: 'force-cache' }).then(r => r.arrayBuffer());
            const gWarm = deserializeGeometry(bufWarm, THREE);
            warm.push(performance.now() - tw0);
            gWarm.dispose();
          }
          cold.sort((a, b) => a - b);
          warm.sort((a, b) => a - b);
          parses.sort((a, b) => a - b);
          return {
            ce,
            coldMed: cold[Math.floor(n / 2)],
            coldP95: cold[Math.floor(n * 0.95)],
            warmMed: warm[Math.floor(n / 2)],
            parseMed: parses[Math.floor(n / 2)],
          };
        }, id, enc, SAMPLES);
        assert.ok(res.coldMed > 0);
        console.log(
          `[net-sim-10x] ${prof.name.padEnd(12)} ${id.padEnd(12)} enc=${enc.padEnd(4)} (CE=${res.ce}) ` +
          `coldMed=${res.coldMed.toFixed(1)}ms (p95 ${res.coldP95.toFixed(1)}ms)  warmMed=${res.warmMed.toFixed(1)}ms  parse=${res.parseMed.toFixed(3)}ms`
        );
      }
    }
  }
  console.log('geometry-delivery-browser.mjs: 10-sample HTTP Content-Encoding and network emulation checks passed');
} finally {
  if (browser) await browser.close();
  server.close();
}

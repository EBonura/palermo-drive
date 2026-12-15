// tools/release/withbrowser.sh node tools/bench/building-sheet.mjs OUTPUT_DIR
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME } from '../build/browser.mjs';

const out = process.argv[2];
assert.ok(out, "Specify the gallery output directory");
mkdirSync(out, { recursive: true });
const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: "export { T, LAYERS, GROUPS, GROUP_SPAN, paintLayer } from './atlas-layers.js'; export { watch, taint } from '../workers/taint.js';",
    resolveDir: fileURLToPath(new URL('../../src/buildings', import.meta.url)),
  },
  globalName: 'atlas', bundle: true, minify: true, write: false,
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  const count = await page.evaluate(() => {
    const { T, LAYERS } = atlas;
    function ctx() {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = T;
      return canvas.getContext('2d', { willReadFrequently: true });
    }
    atlas.watch(CanvasRenderingContext2D.prototype);
    window.first = ctx();
    window.fresh = ctx();
    return LAYERS.length;
  });
  const records = [], seen = new Set();
  for (let start=0; start<count; start+=8) {
    const batch = await page.evaluate(start => {
      const { T, LAYERS, GROUPS, GROUP_SPAN, paintLayer } = atlas;
      const entries = [];
      for (let i=start; i<Math.min(start+8,LAYERS.length); i++) {
        const name = LAYERS[i].name;
        fresh.canvas.width = T;
        atlas.taint.hit = false;
        paintLayer(first,i);
        paintLayer(fresh,i);
        const pixels = c => new Uint32Array(c.getImageData(0,0,T,T).data.buffer);
        const a = pixels(first), b = pixels(fresh);
        let visible=0, solid=0;
        for (let j=0; j<a.length; j++) {
          if (a[j] !== b[j]) throw Error(name+' depends on previous canvas state at '+j);
          if (a[j]>>>24) visible++;
          if ((a[j]>>>24)===255) solid++;
        }
        const family = GROUP_SPAN.findIndex(([lo,n])=>i>=lo && i<lo+n);
        entries.push({i,name,page:atlas.taint.hit,group:GROUPS[family] || '',visible,solid,size:T,
          png:first.canvas.toDataURL().split(',')[1]});
      }
      return entries;
    },start);
    for (const {png,...item} of batch) {
      assert.ok(item.visible && /^[a-z0-9_-]+$/i.test(item.name),item.name);
      assert.ok(!seen.has(item.name),item.name);
      seen.add(item.name);
      writeFileSync(join(out,item.name+'.png'),Buffer.from(png,'base64'));
      records.push(item);
    }
  }
  writeFileSync(join(out,'page.txt'),records.filter(r=>r.page).map(r=>r.name).join(' ')+'\n');
  writeFileSync(join(out,'layers.json'),JSON.stringify(records,null,2));
  writeFileSync(join(out,'index.html'),gallery(records));
  console.log(records.length,'layers drawn and verified');
} finally { await browser.close(); }

function gallery(records) {
  const groups = [...new Set(records.map(r=>r.group).filter(Boolean))].sort();
  for (const name of groups) assert.match(name,/^[a-z0-9_-]+$/i);
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palermo Drive · Building textures</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1510px;padding:3vw;background:#f6f3eb;color:#153d37;font:16px/1.45 system-ui}
h1{font:normal clamp(40px,6vw,84px)/1 Georgia;letter-spacing:-.04em;margin:32px 0 14px}
p{max-width:68ch}nav{display:flex;flex-wrap:wrap;gap:8px;background:#f6f3eb;padding:12px 0;position:sticky;top:0;border-block:1px solid #78958a}
input,select{min-width:0;flex:1 1 140px;background:white;color:inherit;padding:9px;border:1px solid #78958a;border-radius:6px;font:inherit}
output{align-self:center;font-variant-numeric:tabular-nums}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(42vw,205px),256px));gap:22px 12px;margin:24px auto;justify-content:space-evenly}
a{color:inherit;text-decoration:none;overflow-wrap:anywhere}a:hover{text-decoration:underline}
img{display:block;width:100%;aspect-ratio:1;background:repeating-conic-gradient(#c2c6be 0 25%,#e5e7de 0 50%) 0 0/18px 18px}
small{display:block;color:#834621;font:13px monospace;margin-top:9px}
@media(max-width:580px){main{grid-template-columns:repeat(2,minmax(0,1fr))}nav{position:static}}
</style>
<h1>Palermo in detail</h1>
<p>Building textures at their original ${records[0].size} × ${records[0].size} resolution. The grid shows transparency. Some signs are painted backwards because their walls read the image from right to left. The game adds lighting, tint and weathering. Select a tile for its full image.</p>
<nav><input type="search" aria-label="Search by layer name or number" placeholder="Layer name or number">
<select aria-label="Layer group"><option value="">All groups</option>${groups.map(g=>'<option>'+g+'</option>').join('')}</select>
<select aria-label="Transparency"><option value="">All surfaces</option><option>Opaque</option><option>Cutout</option></select>
<output></output></nav>
<main>${records.map(({name,i,group,solid,size})=>`<a data-group="${group}" data-kind="${solid===size*size?'Opaque':'Cutout'}" href="${name}.png"><img loading="lazy" alt="${name}" src="${name}.png"><small>${String(i).padStart(3,'0')} · ${group||'Individual'}</small>${name}</a>`).join('')}</main>
<script>
const [text,group,kind,counter]=document.querySelector('nav').children;
const entries=Array.from(document.links);
function refresh(){
 let n=0;
 for(const a of entries){
   a.hidden=!!((group.value && a.dataset.group!==group.value)||(kind.value && a.dataset.kind!==kind.value)||!a.textContent.toLowerCase().includes(text.value.trim().toLowerCase()));
   if(!a.hidden)n++;
 }
 counter.textContent=n+' / '+entries.length;
}
text.oninput=group.onchange=kind.onchange=refresh;
refresh();
</script></html>`;
}

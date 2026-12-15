// node tools/perf/visual-index.mjs inventory.json [BUILD] > index.html
// Generate a self-contained, searchable companion to VISUAL-COVERAGE.md.
import { join } from 'node:path';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const entries = [];
const add = (family, id, detail) => entries.push([family, id, detail]);
const names = {tree:'Trees',veh:'Parked vehicles',sig:'Signals',poster:'Billboards',sprite:'Vegetation cards'};
for (const [id,p] of Object.entries(data.props)) {
  assert.equal(p.triangles.length,p.buffers.length);
  // Projected variants are resolved only after prepareProp. Their six
  // screen-size slots can share geometry both within and across models.
  const levels = p.projected ? p.projected.map(({triangles,bytes,sharedWith},i)=>{
    assert.ok(triangles > 0 && triangles <= 3000);
    if (sharedWith) {
      const [owner,tier] = sharedWith.split('/');
      const source = data.props[owner]?.projected?.[tier];
      assert.ok(source?.bytes > 0 && source.triangles === triangles);
    } else assert.ok(bytes > 0);
    return 'L'+i+' · '+triangles.toLocaleString('en-GB')+' tris · '+
      (sharedWith ? 'shares '+sharedWith.replace('/', ' L') : (bytes/1024).toFixed(1)+' KiB');
  }) : p.triangles.map((n,i)=>n.toLocaleString('en-GB')+' tris · '+(p.buffers[i].packedBytes/1024).toFixed(1)+' KiB');
  add(p.furniture ? 'Furniture' : names[p.material] || 'Props',id,levels.join('  →  '));
}
for (const id of data.layers) add('Building atlas',id,'Texture layer');
// Use paths from the build itself so the report also catches generated variants.
// Older clients still use the PNGs. Disk totals are not a network estimate.
const build=process.argv[3];
const shipped=new Map();
const size=n=>(n/1024).toFixed(1)+' KiB';
let summary='';
if(build){
  for(const file of readdirSync(join(build,'assets'),{recursive:true})){
    if(!/\.(?:png|webp|jpe?g|avif|gif|svg)$/i.test(file)) continue;
    const path='assets/'+file.replaceAll('\\','/');
    shipped.set(path,statSync(join(build,path)).size);
  }
  const bytes=[...shipped.values()].reduce((a,b)=>a+b,0);
  summary=shipped.size+' packaged images ('+(bytes/1048576).toFixed(2)+' MiB on disk). Includes fallback formats. Downloads vary by route and client.';
}
for(const path of data.images){
  const detail=shipped.has(path)?size(shipped.get(path))+' packaged':build?'Source only at this path':'Source file';
  add('Source images',path,detail);
  shipped.delete(path);
}
for(const [path,n] of [...shipped].sort((a,b)=>b[1]-a[1])) add('Build variants',path,size(n)+' packaged');
for (const path of data.painters) add('Procedural art',path,'Direct candidate');
for (const path of data.viaHelpers) add('Procedural art',path,'Helper candidate');
for (const path of data.contextOnly||[]) add('Procedural art',path,'Canvas drawing candidate');
for (const path of data.meshOnly||[]) add('Model builders',path,'Geometry candidate');
const groups = [...new Set(entries.map(e=>e[0]))].sort();
console.log(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palermo Drive · Asset inventory</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:4vw;max-width:1150px;background:#171218;color:#fff6ec;font:16px/1.45 system-ui}
header{position:sticky;top:0;padding:12px 0;background:#171218}
h1{font-size:clamp(28px,5vw,56px);margin:0}p{color:#cabec3;max-width:76ch}
input,select{padding:12px;background:#332830;color:inherit;border:1px solid #816575;border-radius:6px;font:inherit;min-width:0}
form{display:grid;grid-template-columns:2fr 1fr;gap:8px}
article{display:grid;grid-template-columns:1fr 2fr 2fr;gap:12px;padding:12px 0;border-bottom:1px solid #493b42;align-items:center}
article[hidden]{display:none}code{overflow-wrap:anywhere;color:#ffe1a3}output{display:block;margin-top:8px;font-weight:bold;color:#ff96b7}
small{font-variant-numeric:tabular-nums;color:#c7bdc5}
@media(max-width:680px){article{grid-template-columns:1fr;gap:4px}form{grid-template-columns:1fr 1fr}}
</style>
<h1>Palermo Drive</h1><p>Asset inventory · ${Object.keys(data.props).length} registered props, ${data.layers.length} building layers and ${data.images.length} source images. ${summary} Geometry shows triangles and packed buffer sizes from near to far. L0 to L5 show the six screen-size slots where available. Shared slots reuse the named buffer. Procedural candidates may include tools or unused paths. A listing does not imply visual approval.</p>
<header><form onsubmit="return false"><input type="search" placeholder="Find an asset" aria-label="Find an asset"><select aria-label="Category"><option value="">All assets</option>${groups.map(g=>'<option>'+esc(g)+'</option>').join('')}</select></form><output aria-live="polite"></output></header>
<main>${entries.map(([g,id,n])=>'<article><span>'+esc(g)+'</span><code>'+esc(id)+'</code><small>'+esc(n)+'</small></article>').join('\n')}</main>
<script>
const rows=Array.from(document.querySelectorAll('article'),el=>[el,el.firstChild.textContent,el.textContent.toLowerCase()]);
const [query,category]=document.forms[0].elements;
function filter(){
 const text=query.value.toLowerCase().trim();let n=0;
 for(const [el,g,key] of rows){
  el.hidden=!!((category.value&&category.value!==g)||!key.includes(text));
  if(!el.hidden)n++;
 }
 document.querySelector('output').textContent=n+' / '+rows.length;
}
query.oninput=category.onchange=filter;filter();
</script></html>`);

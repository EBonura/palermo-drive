// node tools/perf/wall-catalogue.mjs > walls.html
// Local review only. Run the game's painters in the viewing browser, including
// its actual sRGB mip filter. No screenshots, web fonts or external requests.
import {createRequire} from 'node:module';
const require=createRequire(new URL('../build/package.json',import.meta.url));
function catalogue() {
  const {T,LAYERS,paintLayer,releaseLayerCanvases,newMips,mipLayer}=art;
  const select=document.querySelector('select'), input=document.querySelector('input[type=search]');
  const grid=document.querySelector('main'), label=document.querySelector('output');
  const scratch=document.createElement('canvas');
  scratch.width=scratch.height=T;
  const ctx=scratch.getContext('2d',{willReadFrequently:true});
  const mips=newMips(1);
  for(const w of [T,...mips.map(m=>m.w)])select.add(new Option(w+' px',w));
  let generation=0;
  function refresh(){
    const id=++generation, q=input.value.trim().toLowerCase(), w=Number(select.value);
    const found=[];
    grid.replaceChildren();
    for(const [i,{name}] of LAYERS.entries()){
      if(!name.toLowerCase().includes(q))continue;
      const card=document.createElement('figure'), c=document.createElement('canvas');
      c.width=c.height=w;
      const text=document.createElement('figcaption');
      text.textContent=String(i).padStart(3,'0')+'  '+name;
      card.append(c,text);
      grid.append(card);
      found.push({i,c});
    }
    label.textContent=found.length+' / '+LAYERS.length;
    let n=0;
    function next(){
      if(id!==generation)return;
      const start=performance.now();
      while(n<found.length){
        const {i,c}=found[n++];
        ctx.save();
        paintLayer(ctx,i);
        ctx.restore();
        const out=c.getContext('2d');
        if(w===T)out.drawImage(scratch,0,0);
        else {
          // Both input and output are top down. The mip filter averages
          // pairs symmetrically, so the two vertical flips cancel.
          mipLayer(ctx.getImageData(0,0,T,T).data,mips,0);
          const level=mips.find(m=>m.w===w);
          out.putImageData(new ImageData(new Uint8ClampedArray(level.data.buffer),w,w),0,0);
        }
        if(performance.now()-start>10)break;
      }
      if(n<found.length)requestAnimationFrame(next);
      else {releaseLayerCanvases();grid.setAttribute('aria-busy','false');}
    }
    grid.setAttribute('aria-busy','true');
    requestAnimationFrame(next);
  }
  const flip=document.querySelector('input[type=checkbox]');
  flip.onchange=()=>grid.classList.toggle('reverse',flip.checked);
  flip.onchange();
  input.oninput=select.onchange=refresh;
  refresh();
}
const code=require('esbuild').buildSync({stdin:{contents:
  "export {T,LAYERS,paintLayer,releaseLayerCanvases} from './src/buildings/atlas-layers.js';"+
  "export {newMips,mipLayer} from './src/buildings/atlas-task.js'",resolveDir:process.cwd()},
  bundle:true,write:false,minify:true,format:'iife',globalName:'art'}).outputFiles[0].text;
console.log(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palermo Drive · Building textures</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1440px;padding:0 4vw 4vw;color:#fff6ec;background:#171218;font:16px/1.4 system-ui}
h1{font-size:clamp(28px,4vw,54px);letter-spacing:-.04em;margin-bottom:0}p{color:#cfbbba}
header{position:sticky;top:0;background:#171218;padding:12px 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
input,select{min-width:0;background:#332830;color:inherit;font:inherit;border:1px solid #927283;padding:10px;border-radius:7px}
.reverse canvas{transform:scaleX(-1)}input[type=search]{flex:1;width:30%}output{color:#ffabbd;font-variant-numeric:tabular-nums}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:18px 12px}
figure{margin:0;max-width:360px}canvas{display:block;width:100%;image-rendering:pixelated;background:repeating-conic-gradient(#564952 0 25%,#473943 0 50%) 0 0/20px 20px}
figcaption{font:13px/1.3 monospace;overflow-wrap:anywhere;margin-top:7px}
</style>
<h1>Palermo Drive · Building textures</h1>
<p>Search by layer name. Select a smaller texture to inspect the detail that survives at distance. The checkerboard shows transparency. Flip horizontally to read the shop signs as they appear from the street.</p>
<header><input type="search" placeholder="Try roof" aria-label="Layer name"><select aria-label="Texture resolution"></select><label><input type="checkbox" checked> Flip horizontally</label><output></output></header>
<main></main><script>${code.replaceAll('</script','<\\/script')}\n(${catalogue})();</script></html>`);

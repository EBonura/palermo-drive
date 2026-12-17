// Render the actual atlas painters at native size. Only shopfronts.js
// differs between these two revisions of the atlas.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const [, ,out,rev]=process.argv;
const old=execFileSync('git',['show',rev+':src/buildings/shopfronts.js'],{encoding:'utf8'});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--disable-gpu']});
try {
  for (const side of ['before','after']) {
    const bundle=await require('esbuild').build({
      entryPoints:['src/buildings/atlas-layers.js'],bundle:true,write:false,globalName:'atlas',
      plugins:side==='before'?[{name:'previous',setup(b){
        b.onLoad({filter:/\/shopfronts\.js$/},()=>({contents:old}));
      }}]:[]
    });
    const page=await browser.newPage();
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    const url=await page.evaluate(()=>{
      const {T,LAYERS,paintLayer}=atlas;
      const canvas=document.createElement('canvas'),tile=document.createElement('canvas');
      canvas.width=3*T;canvas.height=2*T;tile.width=tile.height=T;
      ['g_bar','g_pane','g_farm','g_tabacchi','pwg_0','pwg_3'].forEach((name,i)=>{
        tile.width=T;
        const index=LAYERS.findIndex(l=>l.name===name);
        if(index<0)throw Error(name);
        paintLayer(tile.getContext('2d'),index);
        // Walls unwrap from right to left. Read the lettering from the street.
        const c=canvas.getContext('2d');
        c.setTransform(-1,0,0,1,(i%3+1)*T,Math.floor(i/3)*T);
        c.drawImage(tile,0,0);
      });
      return canvas.toDataURL();
    });
    writeFileSync(join(out,'shops-'+side+'.png'),Buffer.from(url.split(',')[1],'base64'));
    await page.close();
  }
}finally{await browser.close()}

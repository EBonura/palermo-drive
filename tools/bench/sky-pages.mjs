// tools/release/withbrowser.sh node tools/bench/sky-pages.mjs PREVIOUS_BUILD CURRENT_BUILD
// Compare what WebGL actually samples. Height bits also live in alpha.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {SKY_PAGES} from '../../src/render/sky-pages.js';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const [before,after]=process.argv.slice(2).map(p=>join(p,'assets/textures/detail/sky'));
const files=p=>readdirSync(p).filter(f=>f.endsWith('.webp')).sort();
const names=files(before);
assert.deepEqual(names,files(after));
assert.equal(names.length,SKY_PAGES.size);
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal']});
try {
  const page=await browser.newPage();
  await page.evaluate(()=>{
    const gl=document.createElement('canvas').getContext('webgl2');
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
    const a=new Uint8Array(576*576*4), b=new Uint8Array(a.length);
    async function read(url,pixels){
      const img=new Image();
      img.src='data:image/webp;base64,'+url;
      await img.decode();
      if(img.naturalWidth!==576||img.naturalHeight!==576)throw Error('sky page dimensions');
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('incomplete page');
      gl.readPixels(0,0,576,576,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('sky readback failed');
    }
    window.comparePages=async(x,y)=>{
      await read(x,a); await read(y,b);
      for(let i=0;i<a.length;i++)if(a[i]!==b[i])return i;
      return -1;
    };
  });
  let saved=0, changed=0;
  for(const name of names){
    const a=readFileSync(join(before,name)), b=readFileSync(join(after,name));
    if(a.equals(b))continue;
    const offset=await page.evaluate((x,y)=>window.comparePages(x,y),a.toString('base64'),b.toString('base64'));
    assert.equal(offset,-1,name+' first differing channel '+offset);
    changed++;saved+=a.length-b.length;
  }
  console.log({files:names.length,changed,channelsCompared:changed*576*576*4,saved});
} finally {await browser.close();}

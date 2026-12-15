// tools/release/withbrowser.sh node tools/tests/crowd-dyes.mjs [preview.png]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { VARIANTS as cast } from '../../assets/peds/sprites.js';
import { makeWardrobe, CLOTH_GLSL } from '../../src/streetlife/crowd-wardrobe.js';

const atlas = new URL('../../assets/peds/lpc/', import.meta.url);
const {entries,cols,cell:[width,height]} = JSON.parse(readFileSync(new URL('index.json',atlas)));
const variants = new Uint8Array(4), dye = variants.slice(), pos = variants.slice();
const pick = makeWardrobe(cast, new Uint8Array(cast.length).fill(1), variants, dye, pos, pos, true);
const cases = [];
for (let v = 0; v < cast.length; v++) {
  for (let i = 0; i < 4; i++) variants[i] = pick(i,v,0,0);
  if (dye[1]) cases.push({id:entries[v].id, cells:entries[v].cells, dyes:Array.from(dye)});
}
assert.equal(cases.length,14);
const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try {
  const page = await browser.newPage();
  const result = await page.evaluate(async ({src,cases,width,height,cols,shader}) => {
    const atlas = new Image();
    atlas.src = src; await atlas.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width * cases.length; canvas.height = height * 4;
    const gl = canvas.getContext('webgl2');
    const program = gl.createProgram();
    const compile = (type,source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
    };
    compile(gl.VERTEX_SHADER,`void main(){
      gl_Position = vec4(gl_VertexID == 1 ? 3. : -1.,gl_VertexID == 2 ? 3. : -1.,0.,1.);
    }`);
    compile(gl.FRAGMENT_SHADER,`uniform highp sampler2D atlas; uniform float vClip;
      uniform ivec2 origin; out vec4 color;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy) % ivec2(${width},${height});
        float vY = (float(p.y)+.5)/${height}.;
        vec4 c = texelFetch(atlas,origin+ivec2(p.x,${height-1}-p.y),0);
        if(c.a < .5) discard;
        c.rgb = floor(c.rgb*255./8.)/31.;
        ${shader}
        color = c;
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const clip = gl.getUniformLocation(program,'vClip'), origin = gl.getUniformLocation(program,'origin');
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    let png, changed = 0, faces = 0;
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    const skin = new Set([0xf8d0b8,0xe0a078,0xc88060,0x984038,0xd08858,0xa86838,0x784830,0xf8e8e0]);
    for (const dir of [0,8,16]) for (let pose = 0; pose <= 4; pose++) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [x,item] of cases.entries()) {
        const k = item.cells[dir+pose];
        gl.uniform2i(origin,k%cols*width,Math.floor(k/cols)*height);
        for (const [y,d] of item.dyes.entries()) {
          gl.viewport(x*width,(3-y)*height,width,height);
          gl.uniform1f(clip,-d/32); gl.drawArrays(gl.TRIANGLES,0,3);
        }
      }
      if (!pose && !dir) png = canvas.toDataURL();
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      for (const [x,item] of cases.entries()) for (let y = 0; y < 3; y++) {
        let count = 0;
        for (let p = 0; p < width*height; p++) {
          const b = 4*(x*width+p%width+(3*height+Math.floor(p/width))*canvas.width);
          const a = b-4*(3-y)*height*canvas.width;
          if (pixels[a+3] !== pixels[b+3]) throw Error('alpha mismatch');
          if (!pixels[b+3]) continue;
          const key = [0,1,2].reduce((r,t)=>r*256+Math.round(pixels[b+t]*31/255)*8,0);
          const delta = pixels[a]!==pixels[b] || pixels[a+1]!==pixels[b+1] || pixels[a+2]!==pixels[b+2];
          if (skin.has(key)) {
            faces++;
            if (delta) throw Error(item.id+' skin changed '+key.toString(16));
          }
          if (delta) count++;
        }
        if (count < 8) throw Error(item.id+' no visible change '+dir+'/'+pose);
        changed += count;
      }
    }
    return {png,changed,faces};
  },{src:'data:image/png;base64,'+readFileSync(new URL('atlas.png',atlas)).toString('base64'),cases,width,height,cols,shader:CLOTH_GLSL});
  if (process.argv[2]) writeFileSync(process.argv[2],Buffer.from(result.png.split(',')[1],'base64'));
  console.log({changed:result.changed,skinUnchanged:result.faces});
} finally { await browser.close(); }

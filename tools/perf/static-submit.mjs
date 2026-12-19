// node tools/perf/static-submit.mjs
import assert from 'node:assert/strict';
import { staticDrawer } from '../../src/render/static-runs.js';
let actual, multi = 0;
const draw = (...args) => actual.push(args);
let ext = {multiDrawElementsWEBGL(m,c,k,t,o,j,n) {
  multi++;
  for (let i=0; i<n; i++) draw(m,c[k+i],t,o[j+i]);
}};
const drawer = staticDrawer({getExtension:()=>ext}, draw, true);
const r = {firsts:new Int32Array(70), counts:new Int32Array(70)};
let plain = 0, calls = 0;
for (const bytes of [2,4,2,1]) {
  for (let n=1; n<=70; n++) {
    actual = []; r.n = n;
    const expected = [];
    for (let i=0; i<n; i++) {
      r.firsts[i] = (i*743 + n)*3;
      r.counts[i] = (n-i+1)*3;
      expected.push([4,r.counts[i],5121+bytes-1,r.firsts[i]*bytes]);
    }
    const before = multi;
    const submitted = drawer.submit(4,5121+bytes-1,bytes,r);
    assert.equal(submitted, multi>before ? 1 : n);
    assert.deepEqual(actual,expected);
    assert.equal(multi-before,+(!!ext && bytes===4 && n>=3));
    plain += n; calls += multi>before ? 1 : n;
  }
  if (bytes===4) {ext=null; drawer.reset();}
}
console.log('280 ordered range sets, identical counts, types and byte offsets', {plain, calls});

// Optional real GL comparison on a tiny framebuffer, independent of world streaming.
if (process.env.PD_CHROME) {
  const {createRequire} = await import('node:module');
  const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
  const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
  try {
    const page = await browser.newPage();
    await page.addScriptTag({content:staticDrawer.toString()});
    const result = await page.evaluate(()=>{
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const gl = canvas.getContext('webgl2',{antialias:false});
      if (!gl?.getExtension('WEBGL_multi_draw')) throw Error('WEBGL_multi_draw required');
      const program = gl.createProgram();
      for (const [kind,src] of [
        [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(float(gl_VertexID%4)*0.5-0.75,float(gl_VertexID/4)*0.5-0.75,0.,1.);}'],
        [gl.FRAGMENT_SHADER, 'precision mediump float; out vec4 colour; void main(){colour=vec4(1.);}']
      ]) {
        const shader=gl.createShader(kind);
        gl.shaderSource(shader,'#version 300 es\n'+src);
        gl.compileShader(shader); gl.attachShader(program,shader);
      }
      gl.linkProgram(program);gl.useProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array([0,1,4, 6,8,9, 2,3,7, 6,8,9, 8,12,13, 6,8,9, 10,11,15]),gl.STATIC_DRAW);
      const ranges={firsts:Int32Array.of(0,6,12,18), counts:Int32Array.of(3,3,3,3),n:4};
      const render = enable=>{
        gl.clear(gl.COLOR_BUFFER_BIT);
        window.staticDrawer(gl,gl.drawElements.bind(gl),enable).submit(gl.TRIANGLES,gl.UNSIGNED_INT,4,ranges);
        const p = new Uint8Array(64*64*4);
        gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,p);
        return p;
      };
      const a=render(false), b=render(true);
      return {error:gl.getError(), lit:a.filter(v=>v).length/4, differences:a.filter((v,i)=>v!==b[i]).length};
    });
    console.log(result);
    assert.ok(!result.error && result.lit>0 && !result.differences);
  } finally { await browser.close(); }
}

// Build with build-faces.cjs before running this against the standalone lab.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const puppeteer=require('../build/node_modules/puppeteer-core');
(async()=>{
  const b=await puppeteer.launch({executablePath:process.env.PD_CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const p=await b.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await p.goto(pathToFileURL(process.argv[2]||'/tmp/Facci-di-Palermo.html').href);
    await p.waitForSelector('#people button',{timeout:4000});
    const counts=await p.evaluate(async()=>{
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const $=id=>document.getElementById(id);
      let tested=0;
      if($('play').textContent!=='Play')throw Error('reduced motion');
      for(const actor of $('people').children){
        actor.click();
        for(const button of $('expressions').children){
          button.click();await tick();
          if($('pose').textContent!==button.textContent)throw Error(button.textContent);
          const [triangles,draws]=$('cost').textContent.match(/\d+/g).map(Number);
          if(!triangles||triangles>512||draws!==1)throw Error($('cost').textContent);
          tested++;
        }
      }
      $('compare').click();await tick();
      if($('pose').textContent!=='original')throw Error('compare');
      $('compare').click();
      for(const button of $('shots').children){
        button.click();$('play').click();
        const poses=new Set();
        for(const t of [.1,.8,1.2,1.8,2.5,3.85]){
          $('progress').value=t;
          $('progress').dispatchEvent(new Event('input'));
          await tick();poses.add($('pose').textContent);
        }
        if(poses.size<3)throw Error(button.textContent);
      }
      return [tested,$('shots').childElementCount];
    });
    assert.deepEqual(counts,[64,5]);
    await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
    await p.tap('#shots button:nth-child(2)');
    assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
    assert.deepEqual(errors,[]);
    console.log('64 face combinations, 5 reactions, comparison, reduced motion and phone layout passed.');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

// Run with tools/release/withbrowser.sh node tools/reconstruction/report.test-browser.mjs path/to/index.html
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const p=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await p.launch({executablePath:process.env.PD_CHROME});
try {
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 for(const width of [390,1366]){
   await page.setViewport({width,height:844});
   await page.goto(pathToFileURL(process.argv[2]).href);
   assert.deepEqual(errors,[]);
   const count=await page.evaluate(async()=>{
     const select=document.querySelector('#choice');
     if(!select.options.length || select.options.length!==document.querySelectorAll('circle').length)throw Error('Missing map locations');
     for(let i=0;i<select.options.length;i++){
       const prev=select.selectedIndex;
       document.querySelector('#next').click();
       if(select.selectedIndex!==(prev+1)%select.options.length) throw Error('Navigation');
       await Promise.all([...document.images].map(img=>img.decode()));
       if(document.body.scrollWidth>innerWidth)throw Error('Overflow '+select.value);
     }
     for(const btn of document.querySelectorAll('#picks button')){
       btn.click();
       if(btn.getAttribute('aria-pressed')!=='true' || location.hash!=='#'+btn.dataset.id ||
          document.querySelector('#after').src!==btn.querySelector('img').src)throw Error('Wrong preview '+btn.dataset.id);
     }
     for(const btn of document.querySelectorAll('#rail button')){
       btn.click();
       await Promise.all([...document.querySelectorAll('#rail img')].map(img=>img.decode()));
       if(btn.getAttribute('aria-pressed')!=='true'||document.body.scrollWidth>innerWidth)throw Error('Train pair');
     }
     const toggles=document.querySelectorAll('#map + div button');
     for(const toggle of toggles){
       toggle.click();
       if(toggle.getAttribute('aria-pressed')!=='true')throw Error('Map layer');
     }
     for(const panel of document.querySelectorAll('details')){
       panel.open=true;
       if(document.body.scrollWidth>innerWidth)throw Error('Expanded overflow '+panel.querySelector('summary').textContent);
       panel.open=false;
     }
     const slider=document.querySelector('#slider');
     slider.value='73';slider.dispatchEvent(new Event('input'));
     if(slider.parentNode.style.getPropertyValue('--split')!=='73%')throw Error('Wipe');
     document.querySelector('circle').dispatchEvent(new MouseEvent('click'));
     if(select.selectedIndex!==0)throw Error('Map link');
     return select.options.length;
   });
   assert.deepEqual(errors,[]);
   await page.reload();
   assert.equal(await page.$eval('#choice',e=>e.selectedIndex),0);
   assert.deepEqual(errors,[]);
   console.log(width,count,'locations OK');
 }
}finally{await browser.close()}

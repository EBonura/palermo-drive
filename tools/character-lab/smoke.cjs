// Run against the generated offline page. Pass a node_modules directory and
// set CHROME_PATH to the local Chrome / chrome-headless-shell executable.
const modules=require('node:path').resolve(process.argv[2]||'tools/build/node_modules')
const pp=require(modules+'/puppeteer-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
async function test(){
 const browser=await pp.launch({executablePath:process.env.CHROME_PATH,headless:true,
  args:process.platform==='darwin'?['--use-angle=metal','--enable-gpu']:['--enable-unsafe-swiftshader']})
 try{
  for(const mobile of [false,true]){
   const page=await browser.newPage(),errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
   await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1440,height:900})
   await page.goto(pathToFileURL(__dirname+'/creator.html').href)
   const click=s=>mobile?page.tap(s):page.click(s)
   const state=async label=>{
    try{await page.waitForFunction(l=>document.getElementById('step').textContent===l,{timeout:7500},label)}
    catch(e){throw Error('Expected '+label+', got '+await page.$eval('#step',e=>e.textContent)+' '+errors)}
   }
   await state('Stand by door')
   await click('#play')
   await state('Reach for handle')
   await click('#play')
   await click('#doorSide')
   await click('#roof')
   await page.$eval('#seek',e=>{e.value=5;e.dispatchEvent(new Event('input'))})
   await state('Drive')
   await click('#toolbar button:nth-child(4)')
   await click('#pace')
   await state('Drive')
   await click('#pace')
   await click('#next')
   await page.waitForFunction(()=>Math.abs(document.getElementById('seek').valueAsNumber-5.033)<.002,{timeout:1500})
   await click('#prev')
   await click('#roof')
   await click('[data-mode=move]')
   assert.equal(await page.$$eval('#motions button',b=>b.length),15)
   for(const name of await page.$$eval('#motions button',b=>b.map(el=>el.value))){
    await click('#motions [value="'+name+'"]');await state(name)
   }
   await click('#tabs button:last-child')
   for(const i of [1,2,3,4]){
    await click('#inkSets button:nth-child('+i+')')
    assert.equal(await page.$eval('#inkSets button[aria-pressed=true]',b=>b.textContent),['Marina','Blackwork','Mosaico','Giardino'][i-1])
   }
   await click('#save')
   await click('#inkSets button:last-child')
   await click('#load')
   assert.equal(await page.$eval('#inkSets button[aria-pressed=true]',b=>b.textContent),'Giardino')
   await click('#faceView');await click('#pose');await click('#wire');await click('#wire')
   if(mobile)await click('[data-mode=van]')
   if(mobile)await click('#doorSide')
   await click('[data-mode=live]');await state('Idle')
   const enter=()=>mobile?click('#board'):page.keyboard.press('e')
   await enter();await state('Drive')
   await click('#follow')
   await enter();await state('Step down');await state('Idle')
   await enter();await state('Drive')
   if(mobile){
    const p=await page.$eval('[data-key=up]',el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})
    await page.touchscreen.touchStart(...p)
   }else await page.keyboard.down('w')
   await page.waitForFunction(()=>parseInt(document.getElementById('velocity').textContent)>15,{timeout:4000})
   if(mobile)await page.touchscreen.touchEnd()
   else await page.keyboard.up('w')
   await enter();await state('Tuck and roll');await state('Idle')
   if(mobile)await click('[data-key=jump]')
   else await page.keyboard.press('Space')
   await state('Jump')
   await click('#recall');await state('Idle')
   await click('#wide')
   assert(await page.evaluate(()=>document.body.classList.contains('wide')))
   for(const [width,height] of [[844,390],[320,568],[390,844]]){
    await page.setViewport({width,height,isMobile:mobile,hasTouch:mobile})
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1))
   }
   await click('#wide')
   assert.deepEqual(errors,[])
   console.log(mobile?'Touch':'Keyboard','passed')
   await page.close()
  }
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

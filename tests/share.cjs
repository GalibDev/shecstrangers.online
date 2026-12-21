const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const url='https://shecstrangers.online'
async function test(){
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
  try{
    for(const width of [320,390,1280]){
      const page=await browser.newPage({viewport:{width,height:760},hasTouch:width<640})
      page.setDefaultTimeout(4000)
      await page.addInitScript(native=>{
        Object.defineProperty(navigator,'share',{value:native?async data=>{window.shared=data}:undefined})
        Object.defineProperty(navigator,'canShare',{value:()=>true})
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
      },width!==320)
      await page.goto('http://127.0.0.1:8787/'+(width===1280?'en/':'')+'?private=test')
      assert.equal(await page.locator('.share-trigger').count(),1)
      await page.click('.share-trigger')
      const panel=page.locator('.share-panel[open]')
      const box=await panel.boundingBox()
      const icon=await page.locator('.share-trigger').boundingBox()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      if(width<640)assert(box.width===width&&box.y+box.height===760)
      else assert(box.width<330&&box.y>=icon.y+icon.height&&Math.abs(box.x+box.width-icon.x-icon.width)<20)
      const text=width===1280?'Same Campus. New Connections. Join SHEC Strangers!':'একই ক্যাম্পাস, নতুন পরিচয়! SHEC Strangers-এ পরিচয় গোপন রেখে চ্যাট করুন।'
      const links=await panel.locator('a').evaluateAll(items=>items.map(a=>a.href))
      assert.equal(new URL(links[0]).searchParams.get('text'),text+'\n'+url)
      assert.equal(new URL(links[1]).searchParams.get('u'),url)
      const messenger=panel.getByRole('button',{name:/Messenger/})
      if(width===320)assert.equal(await messenger.count(),0)
      else{
        await messenger.click()
        assert.deepEqual(await page.evaluate(()=>window.shared),{text,url})
      }
      await panel.locator('.share-copy').click()
      assert.equal(await page.evaluate(()=>window.copied),url)
      await panel.getByText(/Link copied|কপি হয়েছে/).waitFor()
      if(width===390)await panel.getByText('লিংক কপি করুন').waitFor()
      await page.keyboard.press('Escape')
      await panel.waitFor({state:'hidden'})
      await page.close()
      console.log('Share passed',width)
    }
  }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1})

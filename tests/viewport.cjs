const {webkit,chromium,devices}=require('playwright-core')

async function test(){
  let safari,chrome
  try{
    safari=await webkit.launch()
    chrome=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'})
    async function join(browser,device){
      const page=await browser.newPage(devices[device])
      page.setDefaultTimeout(8000)
      await page.goto('http://127.0.0.1:8787/en/')
      await page.click('.start')
      await page.check('#consent')
      await page.click('.start')
      return page
    }
    const iphone=await join(safari,'iPhone 13')
    const android=await join(chrome,'Pixel 5')
    async function check(page,top,bottom){
      await page.waitForFunction(([y,end])=>{
        const frame=document.querySelector('.session').getBoundingClientRect()
        const composer=document.querySelector('.composer').getBoundingClientRect()
        return Math.abs(frame.top-y)<2&&Math.abs(frame.bottom-end)<2&&
          composer.bottom<=end+1&&composer.top>y&&composer.right<=innerWidth+1
      },[top,bottom])
    }
    for(const page of [iphone,android]){
      await page.waitForSelector('.composer input:enabled')
      const height=await page.evaluate(()=>innerHeight)
      await check(page,0,height)
      await page.focus('.composer input')
      // Emulate keyboard pan and a stale offset during dismissal.
      await page.evaluate(()=>{
        Object.defineProperties(visualViewport,{
          height:{configurable:true,value:innerHeight-310},
          offsetTop:{configurable:true,value:240}
        })
        visualViewport.dispatchEvent(new Event('resize'))
      })
      await check(page,240,height-70)
      await page.evaluate(()=>{
        delete visualViewport.height
        if(!navigator.userAgent.includes('iPhone'))delete visualViewport.offsetTop
        visualViewport.dispatchEvent(new Event('resize'))
      })
      await check(page,0,height)
      await page.evaluate(()=>{
        document.activeElement.blur()
        if(navigator.userAgent.includes('iPhone'))
          Object.defineProperty(visualViewport,'height',{configurable:true,value:innerHeight-310})
        window.dispatchEvent(new Event('pageshow'))
      })
      await page.waitForTimeout(500)
      await check(page,0,height)
      await page.evaluate(()=>{delete visualViewport.offsetTop;delete visualViewport.height})
      await page.setViewportSize({width:780,height:360})
      await check(page,0,360)
      console.log('PASS',page===iphone?'WebKit iPhone':'Chromium Android')
    }
    async function menuAction(page,name){
      await page.tap('.peer summary')
      await page.focus('.peer summary')
      await page.getByRole('button',{name,exact:true}).tap()
      await page.waitForSelector('dialog[open] #action-title')
    }
    for(const page of [iphone,android]){
      await page.setViewportSize({width:390,height:760})
      for(const name of ['Back to Home','End chat','Report','Block']){
        await menuAction(page,name)
        await page.getByRole('button',{name:'Cancel',exact:true}).tap()
      }
      await page.tap('.peer summary')
      await page.tap('.peer strong')
      await page.waitForSelector('.peer details[open]',{state:'detached'})
    }
    await menuAction(iphone,'End chat')
    await iphone.tap('dialog[open] button:last-child')
    await android.getByText('Stranger disconnected').first().waitFor()
    await menuAction(iphone,'Back to Home')
    await iphone.tap('dialog[open] button:last-child')
    await iphone.waitForSelector('fieldset')
    console.log('PASS touch menu, cancel, outside tap, End and Home')
  }finally{await Promise.all([chrome?.close(),safari?.close()])}
}
test().catch(error=>{console.error(error);process.exitCode=1})

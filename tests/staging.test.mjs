import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {unstable_dev} from 'wrangler'

test('staging is isolated, Worker-first and closed on missing setup',async t=>{
  const config=JSON.parse(await readFile('wrangler.jsonc','utf8'))
  const stage=config.env.staging
  assert.notEqual(stage.name,config.name)
  assert.equal(stage.main,'worker/staging.ts')
  assert.equal(stage.workers_dev,false)
  assert.equal(stage.preview_urls,false)
  assert.equal(stage.assets.run_worker_first,true)
  assert.equal(config.routes,undefined)
  assert.deepEqual(stage.routes,[{pattern:'staging.shecstrangers.online',custom_domain:true}])
  assert.equal(stage.vars.STAGING_HOST,'staging.shecstrangers.online')
  const release=JSON.parse(await readFile('wrangler.release.jsonc','utf8'))
  assert.deepEqual(release.env.staging,stage)
  assert.deepEqual(release.routes,['shecstrangers.online/*','www.shecstrangers.online/*'].map(pattern=>({pattern,zone_name:'shecstrangers.online'})))
  assert.equal(stage.vars.PUBLIC_MATCHMAKING,'0')
  assert(!stage.vars.LOCAL && !stage.vars.LOCAL_TEST)
  assert(!stage.vars.TURNSTILE_SECRET && !stage.vars.ADMIN_SUBJECTS)
  assert.notEqual(stage.d1_databases[0].database_id,config.d1_databases[0].database_id)
  assert.notEqual(stage.d1_databases[0].database_name,config.d1_databases[0].database_name)
  assert.deepEqual(stage.durable_objects.bindings,[{name:'ROOMS',class_name:'MatchShard'}])
  assert.deepEqual(stage.migrations,config.migrations)
  const dev=await unstable_dev(stage.main,{env:'staging',config:'wrangler.jsonc',ip:'127.0.0.1',port:0,
    inspectorPort:0,local:true,persist:false,logLevel:'error',experimental:{disableExperimentalWarning:true,disableDevRegistry:true,watch:false}})
  t.after(()=>dev.stop())
  const base='http://127.0.0.1:'+dev.port
  const html=await readFile('dist/index.html','utf8')
  const asset=html.match(/src="(\/assets\/[^"]+\.js)"/)[1]
  for(const path of ['/','/en/',asset,'/robots.txt','/sitemap.xml','/api/admin/reports','/api/ws','/api/verification']){
    const res=await fetch(base+path,{headers:{'x-actor':'fake','x-verified':'1','Cf-Access-Jwt-Assertion':'invalid'}})
    assert.equal(res.status,503,path)
    assert.match(res.headers.get('X-Robots-Tag')||'',/noindex/)
    assert.equal(await res.text(),'')
  }
})

test('staging sessions require a valid signature and the original staging session',async()=>{
  const {signSession,readSession}=await import('../worker/session.ts')
  const secret=crypto.randomUUID()+crypto.randomUUID()
  const id='0.'+crypto.randomUUID()
  const value=await signSession(id,'tester',secret)
  const cookie='__Host-shec='+value
  assert.equal(await readSession(cookie,'tester',secret),id)
  assert.equal(await readSession(cookie,'other',secret),null)
  assert.equal(await readSession(cookie.replace('0.','1.'),'tester',secret),null)
  assert.equal(await readSession('shec='+id,'tester',secret),null)
  assert.equal(await readSession(cookie,'tester',secret+'x'),null)
})

test('password gate, origin, CSRF, static assets, API, admin, WS, expiration and throttle',async t=>{
  const password=crypto.randomUUID(),secret=crypto.randomUUID()+crypto.randomUUID()
  const dev=await unstable_dev('tests/gate-worker.ts',{config:'wrangler.jsonc',env:'staging',ip:'127.0.0.1',port:0,
    vars:{STAGING_PASSWORD:password,SESSION_SECRET:secret,TURNSTILE_SITE_KEY:crypto.randomUUID(),TURNSTILE_SECRET:crypto.randomUUID()},
    inspectorPort:0,local:true,persist:false,logLevel:'error',experimental:{disableExperimentalWarning:true,disableDevRegistry:true,watch:false}})
  t.after(()=>dev.stop())
  const origin='http://127.0.0.1:'+dev.port
  const request=(path,cookie='',method='GET',extra={})=>fetch(origin+path,{method,headers:{cookie,origin,...extra},redirect:'manual'})
  const landing=await request('/')
  const host=(name,path='/')=>request(path,'','GET',{'test-host':name})
  assert.equal((await host('shecstrangers.online')).status,200)
  assert.equal((await host('shecstrangers.online','/api/ws')).status,401)
  assert.equal((await host('shecstrangers.online.invalid')).status,503)
  assert.equal((await host('staging.shecstrangers.online')).status,200)
  assert.equal((await host('staging.shecstrangers.online.invalid')).status,503)
  assert.equal((await host('shec-strangers-staging.test.workers.dev')).status,503)
  const www=await host('www.shecstrangers.online','//example.com/a?x=1&x=%2F')
  assert.equal(www.status,308)
  assert.equal(await www.text(),'https://shecstrangers.online//example.com/a?x=1&x=%2F')
  assert.equal(landing.headers.get('referrer-policy'),'same-origin')
  const form=await landing.text()
  assert(form.includes('type="password"'))
  const csrf=form.match(/name="csrf" value="([^"]+)"/)[1]
  const anti=landing.headers.get('set-cookie').split(';')[0]
  const login=(pw,from=origin,nonce=csrf)=>fetch(origin+'/_login',{method:'POST',redirect:'manual',
    headers:{origin:from,cookie:anti},body:new URLSearchParams({csrf:nonce,password:pw})})
  const html=await readFile('dist/index.html','utf8')
  const asset=html.match(/src="(\/assets\/[^"]+\.js)"/)[1]
  for(const path of [asset,'/api/ws','/api/verification','/api/admin/reports','/robots.txt'])
    assert.equal((await request(path)).status,401)
  assert.equal((await login(password,'https://wrong.invalid')).status,403)
  assert.equal((await login(password,origin,'bad')).status,403)
  assert.equal((await login('incorrect')).status,401)
  const ok=await login(password)
  assert.equal(ok.status,303)
  const header=ok.headers.getSetCookie().find(v=>v.startsWith('__Host-gate='))
  assert(['HttpOnly','Secure','SameSite=Strict','Max-Age=3600'].every(v=>header.includes(v)))
  const cookie=header.split(';')[0]
  assert.equal((await request(asset,cookie)).status,200)
  assert.equal((await request(asset,cookie+'x')).status,401)
  const {signSession}=await import('../worker/session.ts')
  const expired=await signSession('1.'+crypto.randomUUID(),'staging:'+password,secret)
  const apex={'test-host':'shecstrangers.online'}
  for(const path of ['/admin','/admin/?next=https://invalid.example','/admin/mfa']){
    for(const gate of ['','__Host-gate='+expired,cookie+'x']){
      const prompt=await request(path,gate,'GET',apex)
      assert.equal(prompt.status,200)
      assert.match(await prompt.text(),/action="\/_login\?admin=1"/)
    }
  }
  assert.equal((await request('/api/admin/stats?admin=1','','GET',apex)).status,401)
  assert.equal((await request('/admin/start','','POST',apex)).status,401)
  const adminLogin=await fetch(origin+'/_login?admin=1',{method:'POST',redirect:'manual',
    headers:{...apex,origin,cookie:anti},body:new URLSearchParams({csrf,password})})
  assert.equal(adminLogin.status,303)
  assert.equal(new URL(adminLogin.headers.get('location'),origin).pathname,'/admin')
  assert.equal((await request(asset,'__Host-gate='+expired)).status,401)
  const home=await request('/',cookie)
  assert((await home.text()).includes('noindex,nofollow'))
  assert.equal((await request('/api/admin/reports',cookie)).status,403)
  assert.equal((await request('/api/verification',cookie,'POST')).status,200)
  assert.equal((await request('/api/session',cookie,'POST')).status,400)
  assert.equal((await request('/api/verification',cookie,'POST',{origin:'https://wrong.invalid'})).status,403)
  assert.equal((await request('/api/resume',cookie,'POST')).status,401)
  for(let i=0;i<6;i++)await login('incorrect')
  assert.equal((await login(password)).status,429)
})

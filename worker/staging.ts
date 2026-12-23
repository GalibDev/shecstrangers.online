import {receiveSupport,purgeSupport} from './support'
import {ownerRoute,type AdminConfig} from './admin'
import app,{route,type Env} from './index'
import {readSession,signSession} from './session'
export {MatchShard} from './index'

type StagingEnv=Env & AdminConfig & {SUPPORT_FORWARD?:string;STAGING_HOST?:string;SESSION_SECRET?:string;STAGING_PASSWORD?:string;STAGING_SESSION_SECONDS?:string}
const reject=(status:number)=>new Response(null,{status})
const cookie=(name:string,value:string,ttl:number)=>'__Host-'+name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+ttl
const encoder=new TextEncoder()

function loginPage(status=200,admin=false){
  const csrf=crypto.randomUUID()
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow"><title>Private staging · SHEC Strangers</title>
  <style>
  *{box-sizing:border-box}body{background:#FAF8FF;color:#201437;font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100dvh}
  main{background:white;border:1px solid #E4DDF3;padding:28px;border-radius:22px;width:min(92%,390px)}
  h1{margin:0;font-size:26px}p{color:#635977}input,button{font:inherit;padding:14px;border:1px solid #E4DDF3;width:100%;border-radius:14px;margin-top:10px}
  button{background:#DDD6FE;color:inherit;font-weight:600;border:0;cursor:pointer}button:focus-visible,input:focus-visible{outline:2px solid #6D28D9}
  </style></head><body><main><h1>SHEC Strangers</h1><p>Private staging · পরীক্ষামূলক প্রবেশ</p>
  <form method="post" action="/_login${admin?'?admin=1':''}"><input type="hidden" name="csrf" value="${csrf}">
  <label>Staging password · পাসওয়ার্ড<input type="password" autocomplete="current-password" name="password" required maxlength="128"></label>
  ${status===401?'<p role="alert">Incorrect password. আবার চেষ্টা করুন।</p>':''}
  <button>Sign in · প্রবেশ করুন</button></form></main></body></html>`,{status,headers:{
    'Content-Type':'text/html; charset=utf-8','Set-Cookie':cookie('csrf',csrf,600),
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  }})
}

async function login(req:Request,env:StagingEnv,secret:string,password:string,ttl:number){
  if(req.method!=='POST'||req.headers.get('Origin')!==new URL(req.url).origin||
    (req.headers.get('Sec-Fetch-Site')||'same-origin')!=='same-origin')return reject(403)
  const size=Number(req.headers.get('Content-Length'))
  if(!size||size>1024||req.headers.get('Content-Type')?.split(';')[0]!=='application/x-www-form-urlencoded')return reject(400)
  const form=new URLSearchParams(await req.text())
  const csrf=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-csrf=([a-f0-9-]{36})(?:;|$)/)?.[1]
  if(!csrf||form.get('csrf')!==csrf||Array.from(form.keys()).length!==2)return reject(403)
  const ip=req.headers.get('CF-Connecting-IP')||'local'
  const tag=await crypto.subtle.digest('SHA-256',encoder.encode(secret+'|login|'+ip))
  const limit=await env.ROOMS.getByName('match-0').fetch('https://internal/internal/login-limit',{
    method:'POST',headers:{'x-attempt-key':Array.from(new Uint8Array(tag),v=>v.toString(16).padStart(2,'0')).join('')}
  })
  if(!limit.ok)return reject(limit.status===429?429:503)
  const digest=(value:string)=>crypto.subtle.digest('SHA-256',encoder.encode(value))
  const [expected,actual]=await Promise.all([digest(password),digest(form.get('password')||'')])
  const admin=new URL(req.url).search==='?admin=1'
  if(!crypto.subtle.timingSafeEqual(expected,actual))return loginPage(401,admin)
  const id=(Date.now()+ttl*1000)+'.'+crypto.randomUUID()
  const signed=await signSession(id,'staging:'+password,secret)
  const headers=new Headers({Location:admin?'/admin':'/'})
  headers.append('Set-Cookie',cookie('gate',signed,ttl))
  headers.append('Set-Cookie',cookie('csrf','',0))
  return new Response(null,{status:303,headers})
}

async function handle(req:Request,env:StagingEnv) {
  const url=new URL(req.url)
  const {SESSION_SECRET:secret,STAGING_PASSWORD:password}=env
  const ttl=Number(env.STAGING_SESSION_SECONDS)
  if(env.STAGING_HOST!=='staging.shecstrangers.online' ||
    !['https://'+env.STAGING_HOST,'https://shecstrangers.online','https://www.shecstrangers.online'].includes(url.origin) || env.PUBLIC_MATCHMAKING!=='0' ||
    env.LOCAL || env.LOCAL_TEST || env.LOCAL_COUNTRY || !secret || secret.length<43 ||
    !password || password.length<24 || !Number.isInteger(ttl) || ttl<60 || ttl>3600)return reject(503)
  if(url.hostname==='www.shecstrangers.online'){
    url.hostname='shecstrangers.online'
    return Response.redirect(url.href,308)
  }
  if(url.pathname==='/_login')return login(req,env,secret,password,ttl)
  const cookies=req.headers.get('Cookie')||''
  const subject=await readSession(cookies,'staging:'+password,secret,'__Host-gate')
  const expiry=Number(subject?.split('.')[0])
  if(url.pathname==='/admin/callback')return ownerRoute(req,env,null)
  const navigation=req.method==='GET'&&!req.headers.has('Upgrade')
  const adminPage=navigation&&['/admin','/admin/','/admin/mfa','/admin/start'].includes(url.pathname)
  if(adminPage&&url.hostname!=='shecstrangers.online')return Response.redirect('https://shecstrangers.online/admin',302)
  if(!subject||!Number.isSafeInteger(expiry)||expiry<=Date.now()){
    // A remembered MFA session is valid only for dashboard and staff APIs.
    const dashboard=navigation&&(url.pathname==='/admin'||url.pathname==='/admin/')
    if((dashboard||url.pathname.startsWith('/api/admin/'))&&cookies.includes('__Host-device=')&&cookies.includes('__Host-owner=')){
      const response=await ownerRoute(req,env,null)
      if(!dashboard||response.ok)return response
    }
    if(adminPage)return loginPage(200,true)
    if(navigation && ['/','/en/','/en'].includes(url.pathname))return loginPage()
    return reject(401)
  }
  if(adminPage&&url.pathname==='/admin/start')return Response.redirect(url.origin+'/admin',302)
  if(/^\/(api\/)?admin(\/|$)/i.test(url.pathname))return ownerRoute(req,env,subject)
  if(url.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow: /\n')
  if(url.pathname==='/sitemap.xml')return reject(404)
  const headers=new Headers(req.headers)
  const token=await readSession(cookies,subject,secret)
  headers.delete('Cookie')
  if(token && url.pathname.startsWith('/api/'))headers.set('Cookie','shec='+token)
  const safety=cookies.split(';').map(c=>c.trim()).find(c=>c.startsWith('__Host-safety='))
  if(safety&&url.pathname==='/api/session')headers.set('Cookie',[headers.get('Cookie'),safety].filter(Boolean).join('; '))
  const result=await route(new Request(req,{headers}),env,undefined,true,expiry)
  const issued=result.headers.get('Set-Cookie')?.match(/^shec=([^;]+);/)
  if(issued && url.pathname==='/api/session'){
    const signed=await signSession(issued[1],subject,secret)
    const response=new Response(result.body,result)
    response.headers.set('Set-Cookie',cookie('shec',signed,Math.min(Number(env.SESSION_SECONDS),Math.floor((expiry-Date.now())/1000))))
    for(const value of result.headers.getSetCookie())if(value.startsWith('__Host-safety='))response.headers.append('Set-Cookie',value)
    return response
  }
  if(result.headers.get('Content-Type')?.includes('text/html')){
    const html=new HTMLRewriter()
      .on('meta[name="robots"]',{element(el){el.setAttribute('content','noindex,nofollow')}})
      .on('link[rel="canonical"],link[rel="alternate"]',{element(el){el.remove()}})
      .transform(result)
    if(url.hostname===env.STAGING_HOST)html.headers.set('Permissions-Policy','camera=(), microphone=(self), geolocation=()')
    const csp=html.headers.get('Content-Security-Policy')
    if(csp)html.headers.set('Content-Security-Policy',csp.replace("connect-src 'self'", "connect-src 'self' wss://"+url.host))
    return html
  }
  return result
}
export default {
  async fetch(req:Request,env:StagingEnv) {
    let res:Response
    try {res=await handle(req,env)} catch {res=reject(503)}
    if(res.status===101)return res
    const secured=new Response(res.body,res)
    secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive')
    secured.headers.set('Cache-Control','private, no-store')
    // A no-referrer form POST sends Origin: null in browsers, failing the CSRF check.
    secured.headers.set('Referrer-Policy',new URL(req.url).pathname==='/admin/callback'?'no-referrer':'same-origin')
    secured.headers.set('X-Frame-Options','DENY')
    secured.headers.set('X-Content-Type-Options','nosniff')
    return secured
  },
  email:receiveSupport,
  async scheduled(event:ScheduledController,env:StagingEnv){
    await app.scheduled(event,env)
    await purgeSupport(env.DB)
  }
} satisfies ExportedHandler<StagingEnv>

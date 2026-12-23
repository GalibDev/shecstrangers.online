import {supportApi} from './support'
import type {Env} from './index'
import {readSession,signSession} from './session'
import {accounts,adminTTL} from './admin-state'
import {body} from './security'
import {route} from './index'
import {exchange,totpCounter} from './owner'
import {dashboard,page} from './dashboard'

export type AdminConfig={
  STAGING_PASSWORD?:string
  GOOGLE_CLIENT_ID?:string;GOOGLE_CLIENT_SECRET?:string;OWNER_EMAIL?:string;OWNER_TOTP?:string
  ADMIN1_EMAIL?:string;ADMIN2_EMAIL?:string;ADMIN1_TOTP?:string;ADMIN2_TOTP?:string;ADMIN3_EMAIL?:string;ADMIN3_TOTP?:string;ADMIN4_EMAIL?:string;ADMIN4_TOTP?:string
}
const deny=(status=403)=>new Response(null,{status})
const random=()=>crypto.randomUUID()+crypto.randomUUID()
const hash=async(input:string)=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const set=(name:string,value:string,ttl:number,lax=false)=>'__Host-'+name+'='+value+'; Path=/; HttpOnly; Secure; SameSite='+(lax?'Lax':'Strict')+'; Max-Age='+ttl
function redirect(location:string,cookies:string[]){
  const h=new Headers({Location:location})
  for(const c of cookies)h.append('Set-Cookie',c)
  return new Response(null,{status:303,headers:h})
}
async function form(req:Request){
  const size=Number(req.headers.get('Content-Length'))
  if(!size||size>512||req.headers.get('Content-Type')?.split(';')[0]!=='application/x-www-form-urlencoded')return null
  return new URLSearchParams(await req.text())
}

export async function ownerRoute(req:Request,env:Env&AdminConfig,gate:string|null,provider=exchange){
  const {GOOGLE_CLIENT_ID:client,GOOGLE_CLIENT_SECRET:secret,OWNER_EMAIL:email,OWNER_TOTP:seed}=env
  if(!client||!secret||!email||!seed||env.SHARDS!=='1')return deny()
  const emails=[email,env.ADMIN1_EMAIL,env.ADMIN2_EMAIL,env.ADMIN3_EMAIL,env.ADMIN4_EMAIL].map(e=>e?.trim().toLowerCase()||'')
  const seeds=[seed,env.ADMIN1_TOTP,env.ADMIN2_TOTP,env.ADMIN3_TOTP,env.ADMIN4_TOTP]
  if(emails.some(e=>!e)||new Set(emails).size!==accounts.length||seeds.some(k=>!k||atob(k).length!==20)||new Set(seeds.map(k=>atob(k!))).size!==accounts.length)return deny()
  const url=new URL(req.url),path=url.pathname
  const get=req.method==='GET',post=req.method==='POST'
  if((!get&&!post)||req.headers.has('Upgrade')||(post&&req.headers.get('Origin')!==url.origin))return deny()
  const cookie=(key:string)=>req.headers.get('Cookie')?.split(';').map(c=>c.trim()).find(c=>c.startsWith('__Host-'+key+'='))?.split('=')[1]||''
  const binding=await hash(JSON.stringify([client,emails,seeds,secret]))
  const call=(action:string,data:Record<string,string>)=>env.ROOMS.getByName('match-0').fetch('https://internal/internal/owner',{
    method:'POST',body:JSON.stringify({action,binding,gate,...data})
  })
  if(url.origin!=='https://shecstrangers.online')return deny()
  const callback=url.origin+'/admin/callback'
  if(path==='/admin/callback'&&get){
    const state=url.searchParams.get('state'),code=url.searchParams.get('code')
    if(!state||state.length!==72||!code||code.length>2048||!cookie('flow'))return deny()
    const flow=await call('consume',{state,id:await hash(cookie('flow'))})
    if(!flow.ok)return deny()
    const f=await flow.json<{nonce:string;verifier:string;gate:string}>()
    const identity=await provider(code,f.verifier,f.nonce,callback,client,secret,emails)
    if(!identity)return deny()
    const account=accounts[emails.indexOf(identity.email)]
    if(!account)return deny()
    const pending=random()
    const result=await call('pending',{id:await hash(pending),sub:identity.sub,account,gate:f.gate,csrf:crypto.randomUUID()})
    if(!result.ok)return deny()
    // A fresh same-site navigation restores Strict cookies after Google's redirect.
    const response=page('Google account confirmed','<a href="/admin/mfa">Continue to authenticator</a>')
    response.headers.append('Set-Cookie',set('flow','',0,true))
    response.headers.append('Set-Cookie',set('pending',pending,180))
    return response
  }
  const deviceScope='admin-device:'+ (env.STAGING_PASSWORD??'production')
  const loginGate=gate
  const dashboardRequest=get&&(path==='/admin'||path==='/admin/')
  if((dashboardRequest||path.startsWith('/api/admin/'))&&cookie('owner')&&cookie('device')&&env.SESSION_SECRET){
    const device=await readSession(req.headers.get('Cookie')||'',deviceScope,env.SESSION_SECRET,'__Host-device')
    if(device&&Number(device.split('.')[0])>Date.now())gate=device
  }
  // A bookmark, expired browser cookie or stale sign-in tab needs a fresh form.
  if(path==='/admin/start'&&(get||!gate))return redirect('/admin',[])
  if(!gate)return deny()
  if(path==='/admin/start'&&post){
    const data=await form(req)
    if(!cookie('start')||data?.get('csrf')!==cookie('start'))return redirect('/admin',[])
    const flow=random(),nonce=random(),state=random(),verifier=random()
    const response=await call('begin',{id:await hash(flow),nonce,state,verifier})
    if(!response.ok)return deny(response.status)
    const params=new URLSearchParams({client_id:client,redirect_uri:callback,response_type:'code',
      scope:'openid email',state,nonce,prompt:'select_account',code_challenge_method:'S256',code_challenge:await hash(verifier)})
    return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+params,[set('flow',flow,300,true),set('start','',0)])
  }
  if(path==='/admin/mfa'){
    const restart=()=>get?redirect('/admin',[set('pending','',0)]):
      page('Sign in again','<section>এই লগইনের সময় শেষ হয়েছে অথবা নতুন লগইন শুরু হয়েছে। <a href="/admin">Sign in again</a></section>','',403)
    if(!cookie('pending'))return restart()
    const id=await hash(cookie('pending'))
    const p=await call('challenge',{id})
    if(!p.ok)return p.status===403?restart():deny(p.status)
    const {csrf,account}=await p.json<{csrf:string;account:typeof accounts[number]}>()
    const prompt=(status=200)=>page('Authenticator check',`<section>
      <p>SHEC Strangers ${account[0].toUpperCase()+account.slice(1)} · Google sign-in এর ৩ মিনিটের মধ্যে কোড দিন।</p>
      ${status===403?'<p role="alert">কোডটি মেলেনি, মেয়াদ শেষ হয়েছে বা আগেই ব্যবহৃত হয়েছে। নতুন কোড দিয়ে চেষ্টা করুন।</p>':''}
      <form method="post" action="/admin/mfa">
      <input type="hidden" name="csrf" value="${csrf}"><label>Six-digit code
      <input name="code" required type="text" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"></label>
      <label style="display:block;margin:14px 0"><input type="checkbox" name="remember" value="yes"> Remember this device for 30 days<br><small>শুধু নিজের ডিভাইসে ব্যবহার করুন। শেয়ার করা ডিভাইসে এই অপশন বাছবেন না।</small></label>
      <button class="primary">Verify</button></form><a href="/admin">Sign in again</a></section>`,'',status)
    if(get)return prompt()
    const data=await form(req)
    if(data?.get('csrf')!==csrf)return restart()
    const counter=await totpCounter(Uint8Array.from(atob(seeds[accounts.indexOf(account)]!),c=>c.charCodeAt(0)),data.get('code')||'')
    const session=random()
    const remember=data.get('remember')==='yes'
    const ttl=adminTTL(remember)
    const device=remember?(Date.now()+ttl*1000)+'.'+crypto.randomUUID():''
    if(remember&&!env.SESSION_SECRET)return deny(503)
    const signed=remember?await signSession(device,deviceScope,env.SESSION_SECRET!):''
    const check=await call('complete',{id,account,csrf,device,counter:String(counter||0),session:await hash(session)})
    if(check.status===403)return prompt(403)
    if(check.status===429)return page('Too many attempts','<section>১০ মিনিট পরে <a href="/admin">আবার লগইন করুন</a>।</section>','',429)
    if(!check.ok)return deny(check.status)
    return redirect('/admin',[set('owner',session,ttl),set('device',signed,remember?ttl:0),set('pending','',0)])
  }
  const id=await hash(cookie('owner'))
  const csrf=req.headers.get('X-CSRF-Token')||''
  if(dashboardRequest){
    if(cookie('owner')){
      const current=await call('read',{id})
      if(current.ok){
        const info=await current.json<{csrf:string;account:string}>()
        return dashboard(info.csrf,info.account==='owner','SUPPORT_FORWARD' in env,!!env.STAGING_PASSWORD)
      }
    }
    if(!loginGate)return deny()
    const token=crypto.randomUUID()
    const response=page('Admin sign-in',`<form method="post" action="/admin/start"><input type="hidden" name="csrf" value="${token}"><button class="primary">Continue with Google</button></form>`)
    response.headers.set('Set-Cookie',set('start',token,300))
    return response
  }
  if(!cookie('owner')||!path.startsWith('/api/admin/')||url.searchParams.has('shard'))return deny()
  if(path==='/api/admin/access'){
    if(get){
      const auth=await call('read',{id})
      if(!auth.ok)return deny()
      const info=await auth.json<{csrf:string;account:string}>()
      if(info.account!=='owner')return deny()
      const list=await call('list',{id,csrf:info.csrf})
      if(!list.ok)return deny()
      return Response.json((await list.json<{account:typeof accounts[number];enabled:boolean}[]>())
        .map(item=>({...item,email:emails[accounts.indexOf(item.account)]})))
    }
    const change=await body(req)
    if(!change||typeof change.target!=='string'||typeof change.enabled!=='boolean'||Object.keys(change).length!==2)return deny()
    return call('access',{id,csrf,target:change.target,enabled:String(change.enabled)})
  }
  const logout=path==='/api/admin/logout'&&post
  const auth=await call(logout?'logout':get?'read':'write',{id,csrf})
  if(!auth.ok)return deny()
  if(logout){
    const headers=new Headers()
    for(const name of ['owner','device'])headers.append('Set-Cookie',set(name,'',0))
    return new Response(null,{status:204,headers})
  }
  const {account}=await auth.json<{account:string}>()
  if(path==='/api/admin/support'&&'SUPPORT_FORWARD' in env)return supportApi(req,env.DB)
  return route(req,env,async()=>account,true)
}

import app,{type Env} from './index'
import {receiveSupport,purgeSupport} from './support'
import {ownerRoute,type AdminConfig} from './admin'
import {readSession,signSession} from './session'
export {MatchShard} from './index'

type Release=Env & AdminConfig & {SESSION_SECRET?:string;SUPPORT_FORWARD?:string}
export async function staff(req:Request,env:Release,provider?:Parameters<typeof ownerRoute>[3]){
  const url=new URL(req.url)
  const secret=env.SESSION_SECRET
  if(!secret||secret.length<43||url.origin!=='https://shecstrangers.online'||env.LOCAL||env.LOCAL_TEST||env.LOCAL_COUNTRY)
    return new Response(null,{status:403})
  // Bind the Google and MFA exchange to this browser, independently of the staging gate.
  const key='__Host-staff-browser'
  let gate=await readSession(req.headers.get('cookie')||'','production-staff',secret,key)
  if(!gate||Number(gate.split('.')[0])<=Date.now())gate=null
  let issued=''
  if(!gate&&req.method==='GET'&&['/admin','/admin/'].includes(url.pathname)){
    gate=(Date.now()+3600000)+'.'+crypto.randomUUID()
    issued=await signSession(gate,'production-staff',secret)
  }
  const response=await ownerRoute(req,env,gate,provider)
  const secured=new Response(response.body,response)
  if(issued)secured.headers.append('Set-Cookie',key+'='+issued+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600')
  secured.headers.set('Cache-Control','private, no-store')
  secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive')
  secured.headers.set('Referrer-Policy',url.pathname==='/admin/callback'?'no-referrer':'same-origin')
  secured.headers.set('X-Content-Type-Options','nosniff')
  secured.headers.set('X-Frame-Options','DENY')
  return secured
}
export default {
  async fetch(req:Request,env:Release){
    const url=new URL(req.url)
    if(env.LOCAL==='1'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))return app.fetch(req,env)
    if(url.hostname==='www.shecstrangers.online'&&env.PUBLIC_MATCHMAKING==='1'&&['GET','HEAD'].includes(req.method)){
      url.protocol='https:'
      url.host='shecstrangers.online'
      url.port=''
      return Response.redirect(url.href,308)
    }
    if(env.PUBLIC_MATCHMAKING!=='1'||url.origin!=='https://shecstrangers.online'||env.LOCAL||env.LOCAL_TEST||env.LOCAL_COUNTRY)
      return new Response(null,{status:503,headers:{'X-Robots-Tag':'noindex','Cache-Control':'no-store'}})
    if(/^\/(api\/)?admin(\/|$)/i.test(url.pathname)){
      try{return await staff(req,env)}catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}})}
    }
    return app.fetch(req,env)
  },
  email:receiveSupport,
  async scheduled(event:ScheduledController,env:Release){
    await app.scheduled(event,env)
    await purgeSupport(env.DB)
  }
} satisfies ExportedHandler<Release>

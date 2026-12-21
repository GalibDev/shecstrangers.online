import staging from '../worker/staging'
import {receiveSupport} from '../worker/support'
import mailSchema from '../migrations/0003_support.sql'
import strikes from '../migrations/0002_strikes.sql'
import production from '../worker/production'
import {exchange} from '../worker/owner'
// Isolated OAuth transport fixture. Never referenced by either deployment entry.
import {ownerRoute,type AdminConfig} from '../worker/admin'
import type {Env} from '../worker/index'
import schema from '../migrations/0001_moderation.sql'
export {MatchShard} from '../worker/index'
let ready:Promise<unknown>|undefined
export default {
  async fetch(req:Request,env:Env&AdminConfig){
    const mailEnv={...env,SESSION_SECRET:'s'.repeat(48),STAGING_PASSWORD:'p'.repeat(32),STAGING_SESSION_SECONDS:'3600',STAGING_HOST:'shec-strangers-staging.test.workers.dev',PUBLIC_MATCHMAKING:'0',SUPPORT_FORWARD:'test@example.invalid'}
    await (ready??=env.DB.exec(schema+'\n'+strikes+'\n'+mailSchema))
    const url=new URL(req.url)
    if(url.pathname==='/mail-test'){
      let forwarded=false
      const raw='From: Person <sender@example.invalid>\r\nSubject: Example ticket\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nহ্যালো <script>test</script>'
      await receiveSupport({to:'support@shecstrangers.online',from:'sender@example.invalid',rawSize:raw.length,headers:new Headers(),
        raw:new Response(raw).body!,forward:async(address:string)=>{forwarded=address===mailEnv.SUPPORT_FORWARD}
      } as unknown as ForwardableEmailMessage,mailEnv)
      return new Response(null,{status:forwarded?204:400})
    }
    if(url.pathname==='/exchange-test'){
      let status=500
      await exchange('invalid','test','test','https://shecstrangers.online/admin/callback','test','test',[],async(input,init)=>{
        const outgoing=new Request(input,init)
        if(outgoing.redirect==='manual'&&outgoing.method==='POST')status=204
        return new Response(null,{status:400})
      })
      return new Response(null,{status})
    }
    const headers=new Headers(req.headers)
    const origin='https://shecstrangers.online'
    if(url.pathname.startsWith('/release/'))return production.fetch(new Request(origin+url.pathname.slice(8)),{
      ...env,SESSION_SECRET:'z'.repeat(48),PUBLIC_MATCHMAKING:headers.get('release')??'0'
    })
    if(headers.get('origin')===url.origin)headers.set('origin',origin)
    if(headers.has('test-background'))return staging.fetch(new Request(origin+url.pathname,{method:req.method,headers,body:req.body}),mailEnv)
    const response=await ownerRoute(new Request(origin+url.pathname+url.search,{method:req.method,headers,body:req.body}),
      mailEnv,req.headers.get('test-gate')||'gate',async code=>({
        email:(['good','different'].includes(code)?'owner':code)+'@example.invalid',sub:code
      }))
    return response
  }
}

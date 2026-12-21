import strikes from '../migrations/0002_strikes.sql'
import staging from '../worker/staging'
import schema from '../migrations/0001_moderation.sql'
export {MatchShard} from '../worker/index'
// Loopback Wrangler test adapter. No production config references this entry.
let ready:Promise<unknown>|undefined
export default {
  async fetch(req:Request,env:Parameters<typeof staging.fetch>[1]){
    await (ready??=env.DB.exec(schema+'\n'+strikes))
    const url=new URL(req.url)
    const target='https://'+(req.headers.get('test-host')||env.STAGING_HOST)
    const headers=new Headers(req.headers)
    if(headers.get('origin')===url.origin)headers.set('origin',target)
    const res=await staging.fetch(new Request(target+url.pathname+url.search,{method:req.method,headers,body:req.body}),env)
    // Capture before Wrangler rewrites Location to its local preview origin.
    if(res.status===308)return new Response(res.headers.get('location'),{status:308})
    return res
  }
}

import {Moderation} from '../worker/moderation'
import strikes from '../migrations/0002_strikes.sql'
import {BlockedWords} from '../worker/words'
import app,{route,type Env} from '../worker/index'
import schema from '../migrations/0001_moderation.sql'
import {purge} from '../worker/security'
export {MatchShard} from '../worker/index'

// Only bundled by the isolated test harness, never by the Wrangler application entry.
let ready:Promise<unknown>|undefined
export default {
  async fetch(req:Request,env:Env) {
    await (ready??=env.DB.exec(schema+'\n'+strikes))
    if(req.headers.get('test-actor')==='fixture'){
      if(new URL(req.url).pathname==='/test/strikes'){
        const mod=new Moderation(env,0)
        const sid=crypto.randomUUID(),room=crypto.randomUUID()
        const levels=[],durations=[]
        let now=Date.now()
        for(let seq=1;seq<=6;seq++){
          levels.push(await mod.strike(sid,room,seq,now))
          const until=await env.DB.prepare('SELECT expires FROM bans WHERE subject=?').bind(sid).first<number>('expires')
          if(until&&until>now){durations.push((until-now)/3600000);now=until+1}
        }
        const reset=await mod.strike(sid,room,7,now+30*86400000)
        return Response.json({levels,durations,reset})
      }
      if(new URL(req.url).pathname==='/test/words'){
        const actions=await env.DB.prepare("SELECT actor,action,target FROM moderation_actions WHERE action LIKE 'words-%'").all()
        const cache=new BlockedWords()
        const now=Date.now()
        cache.load()
        const skipped=cache.refresh(env.DB,now)===undefined
        await cache.refresh(env.DB,now+301000)
        const refreshed=cache.blocked('নীল পাখি')
        cache.load(JSON.stringify({version:1,entries:[]}))
        const cold=new BlockedWords()
        await cold.restore(env.DB)
        return Response.json({list:cold.page(),actions:actions.results,
          cached:skipped&&refreshed&&cache.blocked('নীল পাখি')&&cold.blocked('নীল পাখি')})
      }
      if(new URL(req.url).pathname==='/test/quota'){
        const {requests}=await req.json<{requests:number}>()
        const snapshot={requests,asOf:new Date().toISOString(),reads:0,writes:0}
        await env.DB.prepare("INSERT OR REPLACE INTO settings VALUES('quota',?)").bind(JSON.stringify(snapshot)).run()
        return new Response(null,{status:204})
      }
      if(new URL(req.url).pathname==='/test/evidence'){
        const row=await env.DB.prepare('SELECT evidence FROM reports LIMIT 1').first<string>('evidence')
        const entries=JSON.parse(row||'[]')
        return Response.json({count:entries.length,trimmed:entries[0]?.text==='sample 3'})
      }
      if(new URL(req.url).pathname==='/test/cleanup'){
        await purge(env.DB,Date.now()+31*86400000)
        const n=await env.DB.prepare('SELECT COUNT(*) AS n FROM reports').first('n')
        const audit=()=>env.DB.prepare('SELECT COUNT(*) AS n FROM moderation_actions').first('n')
        const retained=await audit()
        await purge(env.DB,Date.now()+91*86400000)
        return Response.json({n,retained,remaining:await audit()})
      }
      return route(req,env,async()=>'test-moderator')
    }
    return app.fetch(req,env)
  }
}

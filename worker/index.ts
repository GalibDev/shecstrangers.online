import {voiceEvent,resetVoice,type VoicePeer} from './voice'
import {play,type Player} from './game'
import {readSession,signSession} from './session'
import {BlockedWords} from './words'
import {Budget,sessionLimit,type Snapshot} from './quota'
import { DurableObject } from 'cloudflare:workers'
import { choose, parseEvent, type Candidate, type ServerEvent } from '../protocol'

import {ownerState} from './admin-state'
import {Moderation} from './moderation'
import {admin,body,purge,verify,type Security} from './security'
export interface Env extends Security {
  SESSION_SECRET?:string; ASSETS:Fetcher; ROOMS:DurableObjectNamespace<MatchShard>
  PUBLIC_MATCHMAKING?:string; LOCAL?:string; LOCAL_COUNTRY?:string; SHARDS:string; MAX_CONNECTIONS:string; MAX_SESSIONS?:string; DAILY_DO_UNITS?:string; DAILY_DO_WRITES?:string
  EVENTS_PER_10S:string; SESSION_SECONDS:string; GRACE_SECONDS:string; MESSAGES_PER_10S:string; MAX_LENGTH:string
}
const denied=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
// The server enforces expiry. A fixed Max-Age would drop a renewed socket's cookie on reload.
const chatCookie=(req:Request,id:string)=>'shec='+id+'; HttpOnly; SameSite=Strict; Path=/api'+(req.url.startsWith('https:')?'; Secure':'')
const cookie=(r:Request)=>r.headers.get('Cookie')?.match(/(?:^|;\s*)shec=(\d+\.[a-f0-9-]{36})(?:;|$)/)?.[1]
export async function route(req:Request,env:Env,authenticate=admin,staging=false,gateExpiry=0) {
  const url=new URL(req.url)
  if(!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
  const local=!staging && env.PUBLIC_MATCHMAKING!=='1' && env.LOCAL==='1' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  const adminPath=url.pathname.startsWith('/api/admin/')
  if(!local && !adminPath) {
    // Fail closed for preview hosts, test credentials and incomplete release configuration.
    if((!staging && (env.PUBLIC_MATCHMAKING!=='1' || url.origin!=='https://shecstrangers.online')) ||
      env.LOCAL || env.LOCAL_TEST || !env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET ||
      [env.TURNSTILE_SITE_KEY,env.TURNSTILE_SECRET].some(key=>/^[123]x0{10,}/i.test(key)))
      return denied(503)
  }
  if(req.headers.get('Origin')!==url.origin && !(adminPath && req.method==='GET' && !req.headers.has('Origin'))) return denied(403)
  const ws=url.pathname==='/api/ws' && req.method==='GET' && req.headers.get('Upgrade')?.toLowerCase()==='websocket'
  const challenge=url.pathname==='/api/verification' && req.method==='POST'
  const session=url.pathname==='/api/session' && req.method==='POST'
  const resume=url.pathname==='/api/resume' && req.method==='POST'
  if(!ws && !challenge && !session && !resume && !adminPath) return denied(400)
  const token=cookie(req)
  if((ws||resume)&&!token) return denied(401)
  const headers=new Headers(req.headers)
  for(const key of ['x-actor','x-test','x-verified']) headers.delete(key)
  let shard=token?Number(token.split('.')[0]):crypto.getRandomValues(new Uint32Array(1))[0]%Number(env.SHARDS)
  const hasBody=req.body!==null && req.headers.get('content-length')!=='0'
  if(!adminPath && (url.search || ((ws||resume)&&hasBody)))return denied(400)
  const test=local && env.LOCAL_TEST==='1'
  if(adminPath) {
    const actor=await authenticate(req,env)
    if(!actor) return denied(403)
    headers.set('x-actor',actor)
    shard=Number(url.searchParams.get('shard')||0)
  } else if(challenge) {
    if(hasBody) return denied(400)
    if(!test) return env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET
      ? Response.json({sitekey:env.TURNSTILE_SITE_KEY}):denied(503)
  } else if(session && hasBody) {
    const data=await body(req)
    if(!data || Object.keys(data).length!==2 || data.consent!==true || typeof data.token!=='string' || !data.token || data.token.length>2048) return denied(400)
    if(test) {
      if(!/^\d+\.[a-f0-9-]{36}$/.test(data.token)) return denied(403)
      shard=Number(data.token.split('.')[0])
      if(token && Number(token.split('.')[0])!==shard) return denied(403)
      headers.set('x-test',data.token)
    } else if(!await verify(data.token,env.TURNSTILE_SECRET||'',url.hostname)) return denied(403)
    headers.set('x-verified','1')
  } else if(session) return denied(400)
  if(!Number.isInteger(shard)||shard<0||shard>=Number(env.SHARDS)) return denied(400)
  if(!adminPath)headers.delete('content-length')
  headers.delete('x-voice')
  if(ws&&((staging&&gateExpiry&&url.hostname==='staging.shecstrangers.online')||(local&&env.LOCAL_TEST==='1')))headers.set('x-voice','1')
  headers.delete('x-gate-exp')
  if(staging && gateExpiry)headers.set('x-gate-exp',String(gateExpiry))
  headers.delete('Authorization')
  headers.delete('Cookie')
  if(token)headers.set('Cookie','shec='+token)
  headers.set('x-shard',String(shard))
  headers.set('x-country',local?(env.LOCAL_COUNTRY||'BD'):String(req.cf?.country||''))
  headers.delete('x-browser')
  const secret=env.SESSION_SECRET
  if(session&&secret){
    const stamp=await readSession(req.headers.get('cookie')||'','moderation',secret,'__Host-safety')
    if(stamp&&Number(stamp.split('.')[0])>Date.now())headers.set('x-browser',stamp.split('.')[1])
  }
  const result=await env.ROOMS.getByName('match-'+shard).fetch(new Request(req.url,{method:req.method,headers,body:adminPath?req.body:null}))
  if(!session||!result.headers.has('x-browser'))return result
  const secured=new Response(result.body,result)
  secured.headers.delete('x-browser')
  if(secret){
    const value=await signSession((Date.now()+31*86400000)+'.'+result.headers.get('x-browser'),'moderation',secret)
    secured.headers.append('Set-Cookie','__Host-safety='+value+'; HttpOnly; SameSite=Strict; Path=/; Secure; Max-Age=2678400')
  }
  return secured
}
export default {
  async fetch(req:Request,env:Env) {
    try {
      const response=await route(req,env)
      if(response.status===101 || !new URL(req.url).pathname.startsWith('/api/'))return response
      const secured=new Response(response.body,response)
      secured.headers.set('X-Robots-Tag','noindex, nofollow')
      secured.headers.set('Cache-Control','no-store')
      secured.headers.set('X-Content-Type-Options','nosniff')
      secured.headers.set('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
      return secured
    } catch { return denied(503) }
  },
  async scheduled(_event,env) { await purge(env.DB) }
} satisfies ExportedHandler<Env>

type State = Candidate & Player & VoicePeer & {
  voiceBeta?:boolean
  offer?:{room:string;expires:number;accepted:boolean}
  exp:number; waiting:boolean; peer:string; room:string; until:number
  seq:number; incoming:number; seen:number; delivered:number
  liked?:boolean
  supportsGame?:boolean
  reactions?:number; mutedUntil?:number
  window:number; events:number; sends:number; typing:number; read:number
}
type Entry={ws:WebSocket;s:State}
function emit(ws:WebSocket,event:ServerEvent) {
  if(ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify(event))
}
function clearRoom(s:State) {
  delete s.liked
  resetVoice(s)
  delete s.game
  delete s.inviteAfter
  delete s.offer
  s.peer=s.room=''
  s.seq=s.incoming=s.seen=s.delivered=s.until=s.read=s.typing=0
  s.waiting=false
}
function save({ws,s}:Entry) { ws.serializeAttachment(s) }

export class MatchShard extends DurableObject<Env> {
  private shard=Number(this.ctx.id.name?.split('-')[1]||0)
  private words=new BlockedWords()
  private peakDay=''
  private peak=0
  private moderation=new Moderation(this.env,this.shard)
  private sql=this.ctx.storage.sql
  private waiting=new Map<string,Entry>()
  private budget=new Budget(this.ctx.storage.kv,this.env)
  private sessionCount=0
  private live=new Map<string,Entry>()
  private maintenance=false
  private wake=Infinity
  private countDue=Infinity
  constructor(ctx:DurableObjectState,env:Env) {
    super(ctx,env)
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,sid TEXT UNIQUE,exp INTEGER,backup TEXT,until INTEGER DEFAULT 0)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY,exp INTEGER)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS limits(k TEXT PRIMARY KEY,expires INTEGER,n INTEGER)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS totals(day TEXT PRIMARY KEY,sessions INTEGER,matches INTEGER)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS daily_peak(day TEXT PRIMARY KEY,n INTEGER NOT NULL)')
    this.sql.exec('CREATE INDEX IF NOT EXISTS session_exp ON sessions(exp)')
    this.sql.exec('CREATE INDEX IF NOT EXISTS session_grace ON sessions(until) WHERE until>0')
    this.sql.exec('CREATE INDEX IF NOT EXISTS throttle_exp ON limits(expires)')
    this.sessionCount=Number(this.sql.exec('SELECT count(*) AS n FROM sessions').one().n)
    this.restoreSockets()
    ctx.blockConcurrencyWhile(async()=>{
      await this.moderation.load()
      const settings=await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('maintenance','quota')").all<{key:string;value:string}>()
      await this.words.restore(env.DB)
      for(const row of settings.results){
        if(row.key==='maintenance')this.maintenance=row.value==='1'
        if(row.key==='quota')this.budget.observe(JSON.parse(row.value))
      }
      this.wake=(await ctx.storage.getAlarm())??Infinity
      this.observePeak()
      this.countDue=Number(this.ctx.storage.kv.get<number>('countDue')??Infinity)
    })
  }
  protected restoreSockets() {
    this.live.clear()
    this.waiting.clear()
    for(const ws of this.ctx.getWebSockets()) {
      const s:State=ws.deserializeAttachment()
      if(s && ws.readyState===WebSocket.OPEN) {
        const entry={ws,s}
        this.live.set(s.sid,entry)
        if(s.waiting)this.waiting.set(s.sid,entry)
      }
    }
  }
  private schedule(at:number) {
    if(at<this.wake) {
      this.wake=at
      this.ctx.waitUntil(this.ctx.storage.setAlarm(at))
    }
  }
  private observePeak(){
    const now=Date.now(),day=new Date(now).toISOString().slice(0,10)
    if(day!==this.peakDay){
      this.peakDay=day
      this.peak=Number(this.sql.exec('SELECT n FROM daily_peak WHERE day=?',day).toArray()[0]?.n??0)
    }
    if(this.live.size)this.schedule((Math.floor(now/86400000)+1)*86400000)
    if(this.live.size<=this.peak)return
    if(!this.peak)this.sql.exec('DELETE FROM daily_peak WHERE day<?',new Date(now-29*86400000).toISOString().slice(0,10))
    this.sql.exec('INSERT INTO daily_peak VALUES(?,?) ON CONFLICT(day) DO UPDATE SET n=max(n,excluded.n)',day,this.live.size)
    this.peak=this.live.size
    this.budget.charge('writes')
  }
  private changed() {
    if(!this.waiting.size||this.countDue!==Infinity) return
    this.countDue=Date.now()+3000
    this.ctx.storage.kv.put('countDue',this.countDue)
    this.schedule(this.countDue)
  }
  private occupied(){
    return this.live.size+this.sql.exec<{n:number}>('SELECT COUNT(*) AS n FROM sessions WHERE until>0 AND until>?',Date.now()).one().n
  }
  private lookup(token:string) {
    return this.sql.exec<{sid:string;exp:number;backup:string|null;until:number}>(
      'SELECT sid,exp,backup,until FROM sessions WHERE token=? AND exp>?',token,Date.now()).toArray()[0]
  }
  private allow(key:string,max:number,ms=60000) {
    const now=Date.now()
    // Do not keep writing for denied attempts. Keep active window expiry unchanged.
    const hit=this.sql.exec('UPDATE limits SET n=n+1 WHERE k=? AND expires>? AND n<? RETURNING n',key,now,max).toArray()
    if(hit.length){this.budget.charge('writes');return true}
    const fresh=this.sql.exec('INSERT INTO limits VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET n=1,expires=excluded.expires WHERE expires<=? RETURNING n',key,now+ms,now).toArray()
    if(fresh.length)this.budget.charge('writes',5)
    return !!fresh.length
  }
  private count(session:number) {
    if(!session)this.budget.charge('writes')
    this.sql.exec('INSERT INTO totals VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET sessions=sessions+excluded.sessions,matches=matches+excluded.matches',new Date().toISOString().slice(0,10),session,1-session)
    if(!this.ctx.storage.kv.get('flush')) {
      const due=Date.now()+60000
      this.ctx.storage.kv.put('flush',due)
      this.schedule(due)
    }
  }
  fetch(req:Request) {
    this.budget.charge('calls')
    const path=new URL(req.url).pathname
    if(path==='/internal/owner')return req.json<Record<string,string>>().then(data=>
      ownerState(this.ctx.storage.kv,data,(key,n)=>this.allow(key,n,600000)))
    if(path==='/internal/login-limit') {
      const tag=req.headers.get('x-attempt-key')
      if(!tag || !/^[a-f0-9]{64}$/.test(tag))return denied(403)
      const now=Date.now()
      this.schedule(now+600000)
      return denied(this.allow('login-all',80,600000) && this.allow('login:'+tag,8,600000)?204:429)
    }
    if(path.startsWith('/api/admin/'))return this.ctx.blockConcurrencyWhile(async()=>{
      try {
        if(!req.headers.get('x-actor'))return denied(403)
        if(path==='/api/admin/words'){
          if(this.env.SHARDS!=='1')return denied(503)
          if(!this.allow('words:'+req.headers.get('x-actor'),90))return denied(429)
          return await this.words.admin(req,this.env.DB,Number(this.env.MAX_LENGTH))
        }
        if(path==='/api/admin/stats' && req.method==='GET') {
          const now=Date.now()
          const days=Array.from({length:30},(_,i)=>new Date(now-(29-i)*86400000).toISOString().slice(0,10))
          const pending=this.sql.exec('SELECT * FROM totals WHERE day>=?',days[0]).toArray()
          const peaks=this.sql.exec('SELECT * FROM daily_peak WHERE day>=?',days[0]).toArray()
          const [today,reports,bans,usage]=await this.env.DB.batch<Record<string,unknown>>([
            this.env.DB.prepare('SELECT day,sessions,matches FROM daily_stats WHERE day>=? AND shard=?').bind(days[0],this.shard),
            this.env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE reviewed=0 AND expires>? AND shard=?').bind(Date.now(),this.shard),
            this.env.DB.prepare('SELECT COUNT(*) AS n FROM bans WHERE (expires IS NULL OR expires>?) AND shard=?').bind(Date.now(),this.shard),
            this.env.DB.prepare("SELECT value FROM settings WHERE key='quota'")
          ])
          const history=days.map(day=>{
            const saved=today.results.find(row=>row.day===day)
            const local=pending.find(row=>row.day===day)
            const total=(key:string)=>saved||local?Number(saved?.[key]??0)+Number(local?.[key]??0):null
            return {day,sessions:total('sessions'),matches:total('matches'),peak:peaks.find(row=>row.day===day)?.n??null}
          })
          const metrics={Connected:this.live.size,Waiting:this.waiting.size,
            Sessions:history[29].sessions??0,Matches:history[29].matches??0,
            'Open reports':reports.results[0].n,'Active bans':bans.results[0].n}
          const cap=Number(this.env.MAX_CONNECTIONS)
          const limits:Record<string,number[]>={'Active connections':[this.live.size,cap],'Unexpired sessions':[this.sessionCount,sessionLimit(this.env)]}
          const snapshot=JSON.parse(String(usage.results[0]?.value||'null'))
          this.budget.observe(snapshot)
          if(snapshot?.asOf){
            if(snapshot.doWrites!=null){
              limits['Estimated DO request units / UTC day']=[snapshot.doRequests+Math.ceil(snapshot.frames/20),100000]
              limits['DO rows read / UTC day']=[snapshot.doReads,5000000]
              limits['DO rows written / UTC day']=[snapshot.doWrites,100000]
              limits['DO duration GB-s / UTC day']=[Math.ceil(snapshot.duration),13000]
            }
            limits['Worker requests / UTC day']=[snapshot.requests,100000]
            limits['D1 rows read / UTC day']=[snapshot.reads,5000000]
            limits['D1 rows written / UTC day']=[snapshot.writes,100000]
          }
          const capacity=this.budget.capacity(this.occupied(),this.sessionCount)
          return Response.json({metrics,history,limits,capacity,doRequests:snapshot?.doRequests,frames:snapshot?.frames,maintenance:this.maintenance,asOf:snapshot?.asOf})
        }
        if(path==='/api/admin/maintenance' && req.method==='POST'){
          const data=await body(req)
          if(!data||typeof data.enabled!=='boolean'||Object.keys(data).length!==1)return denied(400)
          const value=data.enabled?'1':'0'
          await this.env.DB.batch([
            this.env.DB.prepare("INSERT OR REPLACE INTO settings VALUES('maintenance',?)").bind(value),
            this.env.DB.prepare('INSERT INTO moderation_actions VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),req.headers.get('x-actor'),'maintenance',value,Date.now())
          ])
          this.maintenance=data.enabled
          if(this.maintenance){
            for(const item of this.waiting.values()){
              item.s.waiting=false
              save(item)
              emit(item.ws,{type:'error',code:'busy'})
            }
            this.waiting.clear()
          }
          return denied(204)
        }
        return await this.moderation.admin(req,sid=>{
          const entry=this.live.get(sid)
          if(entry)this.expire(entry)
        })
      }catch{return denied(503)}
    })
    if(this.maintenance && path!=='/api/resume' && path!=='/api/ws')return denied(503)
    if(path==='/api/verification') {
      if(!this.allow('test',Number(this.env.SESSIONS_PER_MINUTE)*2)) return denied(429)
      const token=req.headers.get('x-shard')+'.'+crypto.randomUUID()
      const expiry=Date.now()+300000
      this.sql.exec('INSERT INTO challenges VALUES(?,?)',token,expiry)
      this.schedule(expiry)
      return Response.json({test:token})
    }
    const now=Date.now(),max=Number(this.env.MAX_CONNECTIONS)
    const token=cookie(req)||''
    const row=this.lookup(token)
    if(req.method==='POST') {
      const test=req.headers.get('x-test')
      if(test && !this.sql.exec('DELETE FROM challenges WHERE id=? AND exp>? RETURNING id',test,now).toArray().length)return denied(403)
      if(row){
        if(this.budget.pressure().tier==='emergency')return denied(429)
        if(this.moderation.banned(row.sid))return denied(req.headers.has('x-verified')?423:403)
        if(row.until<=now&&!this.live.has(row.sid)&&!this.budget.capacity(this.occupied(),this.sessionCount).available)return denied(429)
        const result=denied(204)
        if(req.headers.has('x-verified')){
          result.headers.set('x-browser',row.sid)
          result.headers.set('Set-Cookie',chatCookie(req,token))
        }
        return result
      }
      if(!req.headers.has('x-verified')) return denied(401)
      if(!this.allow('issue',Number(this.env.SESSIONS_PER_MINUTE)))return denied(429)
      const capacity=this.budget.capacity(this.occupied(),this.sessionCount)
      if(!capacity.remaining||!capacity.available)return denied(429)
      const sid=req.headers.get('x-browser')||crypto.randomUUID()
      if(this.moderation.banned(sid))return denied(423)
      if(req.headers.has('x-browser')){
        if(this.live.has(sid))return denied(409)
        if(this.sql.exec('DELETE FROM sessions WHERE sid=? RETURNING sid',sid).toArray().length)this.sessionCount--
      }
      this.budget.charge('writes',10)
      const id=req.headers.get('x-shard')+'.'+crypto.randomUUID()
      const ttl=Number(this.env.SESSION_SECONDS), exp=now+ttl*1000
      this.sql.exec('INSERT INTO sessions(token,sid,exp) VALUES(?,?,?)',id,sid,exp)
      this.sessionCount++
      this.count(1)
      this.schedule(exp)
      return new Response(null,{status:204,headers:{
        'x-browser':sid,'Set-Cookie':chatCookie(req,id),
        'Cache-Control':'no-store'
      }})
    }
    if(!row) return denied(401)
    if(this.maintenance && row.until<=now)return denied(503)
    if(this.moderation.banned(row.sid))return denied(403)
    if(!this.allow('ws:'+row.sid,Number(this.env.CONNECTS_PER_MINUTE)))return denied(429)
    if(this.live.has(row.sid)) return denied(409)
    const resume=row.until>now&&!!row.backup
    if(this.budget.pressure().tier==='emergency'||this.live.size>=max||(!resume&&!this.budget.capacity(this.occupied(),this.sessionCount).available)) return denied(503)
    this.budget.charge('writes',4)
    const {0:client,1:ws}=new WebSocketPair()
    const s:State=row.backup?JSON.parse(row.backup):{
      sid:row.sid,exp:row.exp,bd:req.headers.get('x-country')==='BD',
      last:'',worldwide:false,interests:[],window:now,events:0,sends:0
    }
    s.voiceBeta=req.headers.get('x-voice')==='1'
    resetVoice(s)
    const deadline=Number(req.headers.get('x-gate-exp'))
    if(deadline) {
      s.exp=Math.min(s.exp,deadline)
      if(s.exp<=now)return denied(401)
      this.schedule(s.exp)
    }
    if(!row.backup) clearRoom(s)
    if(row.backup) this.sql.exec('UPDATE sessions SET backup=NULL,until=0 WHERE sid=?',s.sid)
    this.ctx.acceptWebSocket(ws)
    const entry={ws,s}
    this.live.set(s.sid,entry)
    this.observePeak()
    const other=this.live.get(s.peer)
    if(s.room && row.until>now && other?.s.room===s.room && other.s.peer===s.sid && other.s.until>now) {
      resetVoice(other.s)
      s.until=other.s.until=0
      save(other)
      this.matched(entry)
      this.matched(other)
    } else if(s.room && row.until>now && !other && this.sql.exec("SELECT sid FROM sessions WHERE sid=? AND until>?",s.peer,now).toArray().length) {
      s.until=row.until
      this.schedule(row.until)
      emit(ws,{type:"reconnecting",room:s.room})
    } else {
      const lost=s.room
      clearRoom(s)
      if(lost) emit(ws,{type:'disconnected',room:lost})
      else emit(ws,{type:'ready'})
    }
    save(entry)
    this.changed()
    return new Response(null,{status:101,webSocket:client})
  }
  private renewActive(s:State,now:number){
    // Never extend a staging gate or resurrect an expired session.
    if(this.env.PUBLIC_MATCHMAKING!=='1'&&this.env.LOCAL!=='1')return
    const ttl=Number(this.env.SESSION_SECONDS)*1000
    if(s.exp<=now||s.exp-now>ttl/2)return
    const exp=now+ttl
    const updated=this.sql.exec('UPDATE sessions SET exp=? WHERE sid=? AND exp>?',exp,s.sid,now)
    if(updated.rowsWritten){
      this.budget.charge('writes',updated.rowsWritten)
      s.exp=exp
    }
  }
  private matched({ws,s}:Entry) {
    emit(ws,{type:'match',room:s.room,seq:s.seq})
    if(s.game)emit(ws,{type:'game',room:s.room,game:s.game.view})
  }
  private enqueue(entry:Entry) {
    const {ws,s}=entry
    const pool=Array.from(this.waiting.values()).filter(p=>p.s.waiting && !this.moderation.blocked(s.sid,p.s.sid) && !this.moderation.banned(p.s.sid) && p.s.exp>Date.now() && p.ws.readyState===WebSocket.OPEN)
    const candidate=choose(s,pool.map(p=>p.s))
    const other=candidate && this.live.get(candidate.sid)
    if(!other) {
      s.waiting=true
      this.waiting.set(s.sid,entry)
      save(entry)
      emit(ws,{type:'searching'})
      emit(ws,{type:'online',count:this.live.size})
      return
    }
    this.pair(entry,other)
  }
  private pair(entry:Entry,other:Entry){
    this.count(0)
    this.waiting.delete(entry.s.sid)
    this.waiting.delete(other.s.sid)
    if(entry.s.offer&&entry.s.offer.room===other.s.offer?.room){
      delete entry.s.offer
      delete other.s.offer
    }else{
      this.withdraw(entry.s)
      this.withdraw(other.s)
    }
    // One synchronous turn owns both queue removals and both attachments.
    const room=crypto.randomUUID()
    for(const [a,b] of [[entry,other],[other,entry]]) {
      clearRoom(a.s)
      this.renewActive(a.s,Date.now())
      a.s.room=room
      a.s.peer=a.s.last=b.s.sid
      save(a)
    }
    this.matched(entry)
    this.matched(other)
  }
  private withdraw(s:State){
    if(!s.offer)return
    const other=this.live.get(s.last)
    if(other?.s.offer?.room===s.offer.room){
      delete other.s.offer
      save(other)
      emit(other.ws,{type:'withdraw',room:s.offer.room})
    }
    delete s.offer
  }
  private detach(entry:Entry) {
    const {s}=entry
    this.moderation.forget(s.room)
    if(s.until&&s.peer&&!this.live.has(s.peer)){
      this.sql.exec('UPDATE sessions SET until=0 WHERE sid=? AND until>0',s.peer)
      this.budget.charge('writes',2)
    }
    const other=this.live.get(s.peer)
    if(other && other.s.room===s.room && other.s.peer===s.sid) {
      clearRoom(other.s)
      save(other)
      emit(other.ws,{type:'disconnected',room:s.room})
    }
    clearRoom(s)
    save(entry)
  }
  private active(ws:WebSocket) {
    const entry=this.live.get(ws.deserializeAttachment()?.sid)
    return entry?.ws===ws?entry:undefined
  }
  webSocketMessage(ws:WebSocket,data:string|ArrayBuffer) {
    this.budget.charge('frames')
    const entry=this.active(ws)
    if(!entry) return
    const {s}=entry,now=Date.now()
    if(s.exp<=now || this.moderation.banned(s.sid)) return this.expire(entry)
    if(now-s.window>=10000) { s.window=now; s.events=s.sends=s.reactions=0 }
    if(++s.events>Number(this.env.EVENTS_PER_10S)) {
      ws.close(4008,'Rate limit')
      this.drop(ws,false)
      return
    }
    save(entry)
    const e=typeof data==='string'?parseEvent(data,Number(this.env.MAX_LENGTH),s.voiceBeta===true):null
    if(!e) return emit(ws,{type:'error',code:'invalid'})
    const tier=this.budget.pressure().tier
    if(tier==='emergency'&&!['report','block','disconnect','finish','cancel'].includes(e.type)){
      emit(ws,{type:'error',code:'busy'})
      ws.close(4013,'Capacity')
      return
    }
    if(tier==='restricted'&&e.type==='typing')return
    if(e.type==='decline'){
      if(s.offer?.room!==e.room||s.room)return
      this.withdraw(s)
      save(entry)
      return emit(ws,{type:'withdraw',room:e.room})
    }
    if(e.type==='again'&&(!s.offer||s.offer.room!==e.room||s.offer.accepted||s.room))return
    const joining=e.type==='join'||e.type==='next'||e.type==='again'
    if((tier==='restricted'||this.maintenance) && joining)return emit(ws,{type:'error',code:'busy'})
    if(joining && !this.allow('join:'+s.sid,Number(this.env.JOINS_PER_MINUTE)))
      return emit(ws,{type:'error',code:'busy'})
    if(e.type==='again'&&s.offer){
      const other=this.live.get(s.last)
      if(!other||other.s.offer?.room!==e.room||other.s.last!==s.sid||other.s.room||
        s.offer.expires<=now||other.s.exp<=now||other.ws.readyState!==WebSocket.OPEN||
        this.moderation.banned(other.s.sid)||this.moderation.blocked(s.sid,other.s.sid)){
        this.withdraw(s)
        save(entry)
        return emit(ws,{type:'withdraw',room:e.room})
      }
      s.offer.accepted=true
      save(entry)
      if(other.s.offer.accepted)this.pair(entry,other)
      else emit(other.ws,{type:'invitation',room:e.room})
      return
    }
    if(e.type==='join' && !s.room && !s.waiting) {
      this.withdraw(s)
      s.supportsGame=e.game===true
      s.interests=e.interests
      s.worldwide=e.worldwide
      return this.enqueue(entry)
    }
    if(e.type==='cancel' && !s.room) {
      this.withdraw(s)
      this.waiting.delete(s.sid)
      s.waiting=false
      save(entry)
      return emit(ws,{type:'cancelled'})
    }
    if(!('room' in e) || !s.room || e.room!==s.room) return emit(ws,{type:'error',code:'room'})
    const room=s.room
    if(e.type==='gameReady'){
      if(!s.supportsGame){s.supportsGame=true;save(entry)}
      return
    }
    if(e.type==='probe')return emit(ws,{type:'alive',room})
    if(e.type==='next'||e.type==='disconnect'||e.type==='finish') {
      const peer=e.type==='disconnect'?undefined:this.live.get(s.peer)
      const eligible=peer&&peer.s.room===room&&peer.s.peer===s.sid
      this.detach(entry)
      if(e.type==='next'){
        this.enqueue(entry)
        if(!s.waiting)return
      }else emit(ws,{type:'ended',room})
      if(peer&&eligible)for(const participant of [entry,peer]){
        participant.s.offer={room,expires:now+60000,accepted:false}
        save(participant)
        emit(participant.ws,{type:'offer',room})
      }
      return
    }
    if(e.type==='report'||e.type==='block') {
      if(!this.allow(e.type+':'+s.sid,e.type==='report'?Number(this.env.REPORTS_PER_HOUR):20,3600000))
        return emit(ws,{type:'error',code:'moderation'})
      return this.ctx.blockConcurrencyWhile(async()=>{
        try {
          if(e.type==='report') {
            if(!await this.moderation.report(s.sid,s.peer,room,e.category,e.details))
              return emit(ws,{type:'error',code:'moderation'})
          } else await this.moderation.block(s.sid,s.peer,s.exp)
          this.detach(entry)
          emit(ws,{type:e.type==='report'?'reported':'blocked',room})
        } catch {emit(ws,{type:'error',code:'moderation'})}
      })
    }
    const peer=this.live.get(s.peer)
    // Late receipts can cross the peer's close frame. Do not tear down a resumable room.
    if((!peer && s.until>now) || (peer && peer.s.room===room && peer.s.peer===s.sid && peer.ws.readyState!==WebSocket.OPEN)) {
      if(e.type==='send') emit(ws,{type:'error',code:'unavailable'})
      return
    }
    if(!peer || peer.s.room!==room || peer.s.peer!==s.sid || peer.s.exp<=now)
      return emit(ws,{type:'error',code:'room'})
    if(e.type==='like'||e.type==='likeSync'){
      if(e.type==='like'&&!s.liked){
        if((s.mutedUntil??0)>now)return
        s.liked=true
        save(entry)
        if(peer.s.liked)emit(peer.ws,{type:'mutual',room})
      }
      if(s.liked)emit(ws,{type:peer.s.liked?'mutual':'liked',room})
      return
    }
    if(e.type==='voice'||e.type==='clip'){
      if(!s.voiceBeta||!peer.s.voiceBeta||this.moderation.banned(peer.s.sid))return emit(ws,{type:'voice',room,state:'limited'})
      const responses:{target:Entry;event:import('../protocol').VoiceResponse}[]=[]
      voiceEvent(s,peer.s,e,now,tier!=='normal',(event,other)=>responses.push({target:other?peer:entry,event}))
      save(entry)
      if(e.type==='voice'&&e.action==='stop')save(peer)
      for(const {target,event} of responses)emit(target.ws,event)
      return
    }
    if(e.type==='game'){
      // Clients predating Question Game close their socket on unknown frames.
      // An invite itself also proves support on pre-upgrade connections.
      const declared=s.supportsGame
      if(!declared){s.supportsGame=true;save(entry)}
      if(e.action==='invite'&&!peer.s.supportsGame&&!peer.s.game){
        return emit(ws,declared?{type:'gameUnavailable',room}:{type:'error',code:'limit'})
      }
      if(!play(s,peer.s,e.action,e.id,now)){
        if(e.action==='invite'&&!s.game)return emit(ws,{type:'gameWait',room})
        return
      }
      for(const player of [entry,peer]){
        save(player)
        emit(player.ws,{type:'game',room,game:player.s.game?.view??null})
      }
      return
    }
    // IDs are contiguous within this room and reset every time the pair changes.
    const latest=Math.max(s.incoming,peer.s.incoming)
    if(e.type==='react'){
      if(e.id>latest)return emit(ws,{type:'error',code:'invalid'})
      s.reactions=(s.reactions??0)+1
      save(entry)
      if(s.reactions>10)return emit(ws,{type:'error',code:'limit'})
      const reaction={type:'reaction' as const,room,id:e.id,emoji:e.emoji}
      emit(peer.ws,{...reaction,mine:false})
      return emit(ws,{...reaction,mine:true})
    }
    if(e.type==='send') {
      if(e.reply!==undefined&&e.reply>latest)return emit(ws,{type:'error',code:'invalid'})
      if(e.seq<=s.seq) return
      if((s.mutedUntil??0)>now)return emit(ws,{type:'error',code:'limit'})
      if(++s.sends>Number(this.env.MESSAGES_PER_10S)) return emit(ws,{type:'error',code:'limit'})
      s.seq=e.seq
      const refresh=this.words.refresh(this.env.DB,now)
      if(refresh)this.ctx.waitUntil(refresh)
      if(this.words.blocked(e.text)){
        save(entry)
        return this.ctx.blockConcurrencyWhile(async()=>{
          try{
            const level=await this.moderation.strike(s.sid,room,e.seq,now)
            emit(ws,{type:'error',code:'unsafe'})
            emit(ws,{type:'strike',room,level})
            if(level>=3&&level<=5){
              this.detach(entry)
              ws.close(4003,'Suspended')
            }else if(level===6){
              s.mutedUntil=now+60000
              save(entry)
            }
          }catch{emit(ws,{type:'error',code:'moderation'})}
        })
      }
      const id=latest+1
      this.renewActive(s,now)
      this.renewActive(peer.s,now)
      peer.s.incoming=id
      save(entry)
      save(peer)
      this.moderation.remember(room,s.sid,e.text,now)
      const message={type:'message' as const,room,id,reply:e.reply,text:e.text.trim(),time:now}
      emit(peer.ws,{...message,mine:false})
      emit(ws,{...message,mine:true})
    } else if(e.type==='typing' && now-s.typing>=2200) {
      s.typing=now
      save(entry)
      emit(peer.ws,{...e,type:e.type})
    } else if(e.type==='seen'||e.type==='delivered') {
      if(e.id>s.incoming || e.id<=s[e.type]) return
      if(e.type==='seen') {
        if(now-s.read<250) return
        s.delivered=Math.max(s.delivered,e.id)
        s.read=now
      }
      s[e.type]=e.id
      save(entry)
      emit(peer.ws,{...e,type:e.type})
    }
  }
  private expire(entry:Entry) {
    emit(entry.ws,{type:'expired'})
    this.drop(entry.ws,false)
    entry.ws.close(4001,'Expired')
  }
  private drop(ws:WebSocket,grace:boolean) {
    // A close event can wake a hibernated shard after the socket left getWebSockets().
    const s:State=ws.deserializeAttachment()
    if(!s || (this.live.has(s.sid) && this.live.get(s.sid)?.ws!==ws)) return

    const entry={ws,s}
    this.budget.charge('writes',2)
    this.live.delete(s.sid)
    this.withdraw(s)
    this.waiting.delete(s.sid)
    if(grace && s.room) {
      const until=Math.min(s.exp,Date.now()+Number(this.env.GRACE_SECONDS)*1000)
      const other=this.live.get(s.peer)
      if(other && other.s.room===s.room) {
        other.s.until=until
        save(other)
        emit(other.ws,{type:'reconnecting',room:s.room})
      }
      this.sql.exec('UPDATE sessions SET backup=?,until=? WHERE sid=?',JSON.stringify(s),until,s.sid)
      this.schedule(until)
    } else {
      this.detach(entry)
      if(s.exp>Date.now()) this.sql.exec("UPDATE sessions SET backup=? WHERE sid=?",JSON.stringify(s),s.sid)
    }
    ws.serializeAttachment(null)
    this.changed()
  }
  webSocketClose(ws:WebSocket) {
    // Only explicit protocol actions detach a pair. Mobile browsers can
    // close with 1000 when suspending a background tab.
    this.drop(ws,true)
    if(ws.readyState===WebSocket.CLOSING) ws.close(1000)
  }
  webSocketError(ws:WebSocket) { this.drop(ws,true) }
  async alarm() {
    this.budget.charge('calls')
    this.wake=Infinity
    this.observePeak()
    const now=Date.now()
    for(const entry of this.live.values()) {
      const {s,ws}=entry
      if(s.exp<=now) this.expire(entry)
      else if(s.until && s.until<=now) {
        emit(ws,{type:'disconnected',room:s.room})
        this.moderation.forget(s.room)
        clearRoom(s)
        save(entry)
      }
    }
    this.moderation.prune(now)
    this.sql.exec('DELETE FROM challenges WHERE exp<=?',now)
    this.sql.exec('DELETE FROM limits WHERE expires<=?',now)
    this.sessionCount-=this.sql.exec('DELETE FROM sessions WHERE exp<=? RETURNING sid',now).toArray().length
    this.sql.exec('UPDATE sessions SET backup=NULL,until=0 WHERE until>0 AND until<=?',now)
    if(this.countDue<=now) {
      for(const {ws} of this.waiting.values()) emit(ws,{type:'online',count:this.live.size})
      this.countDue=Infinity
      this.ctx.storage.kv.delete('countDue')
    }
    for(const {s} of this.live.values()) if(s.until) this.schedule(s.until)
    const next=this.sql.exec('SELECT min(exp) AS t FROM sessions').one().t
    const grace=this.sql.exec('SELECT min(until) AS t FROM sessions WHERE until>0').one().t
    if(typeof grace==='number')this.schedule(grace)
    const challenge=this.sql.exec('SELECT min(exp) AS t FROM challenges').one().t
    this.schedule(Math.min(this.countDue,typeof next==='number'?next:Infinity,typeof challenge==='number'?challenge:Infinity))
    const due=this.ctx.storage.kv.get<number>('flush')
    if(due && due>now)this.schedule(due)
    if(due && due<=now)await this.ctx.blockConcurrencyWhile(async()=>{
      try {
        const usage=await this.env.DB.prepare("SELECT value FROM settings WHERE key='quota'").first<string>('value')
        if(usage)this.budget.observe(JSON.parse(usage) as Snapshot)
        const totals=this.sql.exec('SELECT * FROM totals').toArray()
        if(totals.length)await this.env.DB.batch(totals.map(r=>this.env.DB.prepare('INSERT INTO daily_stats VALUES(?,?,?,?) ON CONFLICT(day,shard) DO UPDATE SET sessions=sessions+excluded.sessions,matches=matches+excluded.matches').bind(r.day,this.shard,r.sessions,r.matches)))
        this.sql.exec('DELETE FROM totals')
        this.ctx.storage.kv.delete('flush')
      } catch {
        this.ctx.storage.kv.put('flush',now+300000)
        this.schedule(now+300000)
      }
    })
  }
}

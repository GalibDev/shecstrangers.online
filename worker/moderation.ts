import {body,type Security} from './security'

const reject=(status:number)=>new Response(null,{status})
export class Moderation {
  private bans=new Map<string,number>()
  private blocks=new Map<string,number>()
  private recent=new Map<string,{from:string;text:string;time:number}[]>()
  constructor(private env:Security,private shard:number){}
  private pair(a:string,b:string){return [a,b].sort().join(':')}
  async load(){
    const db=this.env.DB
    const [bans,blocks]=await db.batch<Record<string,unknown>>([
      db.prepare('SELECT subject,expires FROM bans WHERE shard=? AND (expires IS NULL OR expires>?)').bind(this.shard,Date.now()),
      db.prepare('SELECT blocker,subject,expires FROM blocks WHERE shard=? AND expires>?').bind(this.shard,Date.now())
    ])
    for(const b of bans.results)this.bans.set(String(b.subject),Number(b.expires??Infinity))
    for(const b of blocks.results)this.blocks.set(this.pair(String(b.blocker),String(b.subject)),Number(b.expires))
  }
  banned(sid:string){return (this.bans.get(sid)||0)>Date.now()}
  blocked(a:string,b:string){return (this.blocks.get(this.pair(a,b))||0)>Date.now()}
  remember(room:string,from:string,text:string,time:number){
    if(!this.recent.has(room) && this.recent.size>=500)this.forget(this.recent.keys().next().value!)
    const items=(this.recent.get(room)||[]).filter(m=>m.time>time-300000)
    this.recent.set(room,[...items.slice(-5),{from,text:text.slice(0,200),time}])
  }
  forget(room:string){this.recent.delete(room)}
  prune(now:number){
    for(const [key,until] of this.blocks)if(until<=now)this.blocks.delete(key)
    for(const [key,until] of this.bans)if(until<=now)this.bans.delete(key)
    for(const [room,items] of this.recent)if(items.at(-1)!.time<now-300000)this.forget(room)
  }
  // Serialized by the single match shard. No message text is passed here.
  async strike(sid:string,room:string,seq:number,now:number){
    const db=this.env.DB
    const old=await db.prepare('SELECT level,updated,room,seq FROM strikes WHERE subject=?').bind(sid)
      .first<{level:number;updated:number;room:string;seq:number}>()
    if(old?.room===room&&old.seq>=seq)return old.level
    const previous=old&&now-old.updated<30*86400000?old.level:0
    const level=Math.min(6,previous+1)
    const writes=[db.prepare('INSERT OR REPLACE INTO strikes VALUES(?,?,?,?,?)').bind(sid,level,now,room,seq)]
    const hours=[0,0,0,1,24,168,0][level]
    const expires=now+hours*3600000
    if(hours)writes.push(db.prepare('INSERT OR REPLACE INTO bans VALUES(?,?,?,?)').bind(sid,this.shard,expires,now))
    if(level===6&&previous<6)writes.push(db.prepare('INSERT INTO reports(id,shard,room,reporter,subject,category,details,evidence,created,expires) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),this.shard,room,'system',sid,'escalation','Repeated violations after a 7-day ban. Review for permanent ban.','[]',now,now+86400000*Number(this.env.REPORT_DAYS)))
    await db.batch(writes)
    if(hours)this.bans.set(sid,expires)
    return level
  }
  async block(sid:string,peer:string,expires:number){
    await this.env.DB.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?,?,?)').bind(this.shard,sid,peer,expires).run()
    this.blocks.set(this.pair(sid,peer),expires)
  }
  async report(sid:string,peer:string,room:string,category:string,details:string){
    const now=Date.now()
    const evidence=(this.recent.get(room)||[]).filter(m=>m.time>now-300000)
      .map(m=>({speaker:m.from===sid?'reporter':'subject',text:m.text,time:m.time}))
    const result=await this.env.DB.prepare('INSERT OR IGNORE INTO reports(id,shard,room,reporter,subject,category,details,evidence,created,expires) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),this.shard,room,sid,peer,category,details.trim(),JSON.stringify(evidence),now,now+86400000*Number(this.env.REPORT_DAYS)).run()
    return result.meta.changes===1
  }
  async admin(req:Request,evict:(sid:string)=>void) {
    const actor=req.headers.get('x-actor')
    if(!actor)return reject(403)
    const url=new URL(req.url)
    const action=url.pathname.slice('/api/admin/'.length)
    const db=this.env.DB,now=Date.now()
    if(req.method==='GET' && (action==='reports'||action==='bans')){
      const offset=Number(url.searchParams.get('offset')||0)
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return reject(400)
      if(action==='bans') {
        const bans=await db.prepare('SELECT subject,created,expires FROM bans WHERE shard=? AND (expires IS NULL OR expires>?) ORDER BY created DESC LIMIT 25 OFFSET ?').bind(this.shard,now,offset).all()
        return Response.json(bans.results)
      }
      const rows=await db.prepare('SELECT id,subject,category,details,created,expires,reviewed FROM reports WHERE shard=? AND expires>? ORDER BY created DESC LIMIT 25 OFFSET ?').bind(this.shard,now,offset).all()
      return Response.json(rows.results)
    }
    if(req.method!=='POST'||!['review','ban','unban'].includes(action))return reject(404)
    const data=await body(req)
    if(!data||Object.keys(data).length!==(action==='ban'?2:1)||typeof data.id!=='string'||!/^[a-f0-9-]{36}$/.test(data.id))return reject(400)
    const id=data.id
    const audit=db.prepare('INSERT INTO moderation_actions VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),actor,action,id,now)
    if(action==='unban') {
      await db.batch([db.prepare('DELETE FROM bans WHERE subject=? AND shard=?').bind(id,this.shard),audit])
      this.bans.delete(id)
    } else {
      const row=await db.prepare('SELECT subject FROM reports WHERE id=? AND shard=? AND expires>?').bind(id,this.shard,now).first<{subject:string}>()
      if(!row)return reject(404)
      if(action==='review') {
        await db.batch([db.prepare('UPDATE reports SET reviewed=1 WHERE id=?').bind(id),audit])
      } else {
        const seconds=data.seconds
        if(seconds!==null && (!Number.isSafeInteger(seconds)||seconds<1||seconds>31536000))return reject(400)
        const expires=seconds===null?null:now+seconds*1000
        await db.batch([db.prepare('INSERT OR REPLACE INTO bans VALUES(?,?,?,?)').bind(row.subject,this.shard,expires,now),audit])
        this.bans.set(row.subject,expires??Infinity)
        evict(row.subject)
      }
    }
    return reject(204)
  }
}

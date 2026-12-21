import PostalMime from 'postal-mime'
import {body} from './security'

type MailEnv={DB:D1Database;SUPPORT_FORWARD?:string}
const retention=30*86400000
const mailbox='support@shecstrangers.online'
const deny=(status:number)=>new Response(null,{status})

export async function receiveSupport(message:ForwardableEmailMessage,env:MailEnv){
  const dest=env.SUPPORT_FORWARD
  if(!dest||message.to.toLowerCase()!==mailbox||dest.toLowerCase()===mailbox){
    message.setReject('Mailbox unavailable')
    return
  }
  // Forward the original before parsing. Parsing or storage failures must not retry delivery.
  const raw=message.rawSize<=512000?new Response(message.raw).arrayBuffer().catch(()=>null):null
  try{await message.forward(dest)}catch{throw Error('Support forwarding failed')}
  try{
    let sender=message.from.slice(0,320)
    let subject=(message.headers.get('subject')||'').slice(0,300)
    let content='See the forwarded original in Gmail. The message exceeded the inbox size limit or could not be decoded.'
    const bytes=await raw
    if(bytes){
      try{
        const parsed=await PostalMime.parse(bytes,{maxNestingDepth:10,maxHeadersSize:32768,maxPartCount:40})
        if(parsed.from?.address)sender=(parsed.from.name+' <'+parsed.from.address+'>').slice(0,320)
        subject=(parsed.subject||subject).slice(0,300)
        const text=(parsed.text||parsed.html?.replace(/<[^>]{0,500}>/g,' ')||'').trim()
        content=text.slice(0,12000)+(text.length>12000||parsed.attachments.length?'\n[More content or attachments in Gmail]':'')
      }catch{ /* Keep metadata only. */ }
    }
    await env.DB.prepare('INSERT INTO support_mail(id,sender,subject,content,received) VALUES(?,?,?,?,?)')
      .bind(crypto.randomUUID(),sender,subject,content,Date.now()).run()
  }catch{console.error('Support inbox storage failed')}
}

export async function supportApi(req:Request,db:D1Database){
  const after=Date.now()-retention
  const url=new URL(req.url)
  if(req.method==='GET'){
    const offset=Number(url.searchParams.get('offset')||0)
    if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return deny(400)
    const [list,count]=await db.batch<Record<string,unknown>>([
      db.prepare('SELECT id,sender,subject,received,opened,resolved FROM support_mail WHERE received>? ORDER BY received DESC LIMIT 26 OFFSET ?').bind(after,offset),
      db.prepare('SELECT count(*) AS n FROM support_mail WHERE opened=0 AND received>?').bind(after)
    ])
    return Response.json({rows:list.results.slice(0,25),more:list.results.length>25,unread:count.results[0].n})
  }
  const data=await body(req)
  if(!data||Object.keys(data).length!==2||typeof data.id!=='string'||!/^[0-9a-f-]{36}$/.test(data.id))return deny(400)
  const {id,action}=data
  if(action==='open'){
    const row=await db.prepare('SELECT opened,content FROM support_mail WHERE id=? AND received>?').bind(id,after).first<{opened:number;content:string}>()
    if(!row)return deny(404)
    if(!row.opened)await db.prepare('UPDATE support_mail SET opened=1 WHERE id=?').bind(id).run()
    return Response.json({content:row.content})
  }
  const sql=action==='delete'?'DELETE FROM support_mail':action==='resolve'?'UPDATE support_mail SET resolved=1':
    action==='reopen'?'UPDATE support_mail SET resolved=0':action==='unread'?'UPDATE support_mail SET opened=0':''
  if(!sql)return deny(400)
  const result=await db.prepare(sql+' WHERE id=? AND received>?').bind(id,after).run()
  return deny(result.meta.changes?204:404)
}

export async function purgeSupport(db:D1Database){
  await db.prepare('DELETE FROM support_mail WHERE received<=?').bind(Date.now()-retention).run()
}

import {body,normalize,unsafe} from './security'

type Entry={term:string;enabled:boolean}
type List={version:number;entries:Entry[]}
const key=(text:string)=>text.match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ')??''
const reject=(status:number)=>new Response(null,{status})
const chunk=500
const pageSize=50
const chunkKey=(i:number)=>'blocked_words:'+String(i).padStart(2,'0')

// Single writer in match-0. The original row holds version and the first 500 entries.
export class BlockedWords {
  private list:List={version:0,entries:[]}
  private positions=new Map<string,number>()
  private starts=new Map<string,number>()
  private refreshAt=0
  private prefix(entry:Entry,delta:number){
    const space=entry.term.indexOf(' ')
    if(!entry.enabled||space<1)return
    const token=entry.term.slice(0,space)
    const count=(this.starts.get(token)??0)+delta
    if(count)this.starts.set(token,count)
    else this.starts.delete(token)
  }
  private index(entry:Entry,i:number){
    this.positions.set(entry.term,i)
    this.prefix(entry,1)
  }
  load(value?:string,pages:{key:string;value:string}[]=[]){
    if(value){
      const next:List & {total?:number}=JSON.parse(value)
      if(next.version>this.list.version){
        for(const page of pages)next.entries.push(...JSON.parse(page.value))
        if(next.entries.length!==(next.total??next.entries.length))throw Error('Incomplete dictionary')
        this.list={version:next.version,entries:next.entries}
        this.positions.clear()
        this.starts.clear()
        next.entries.forEach((entry,i)=>this.index(entry,i))
      }
    }
    this.refreshAt=Date.now()+300000
  }
  async restore(db:D1Database){
    const {results}=await db.prepare("SELECT key,value FROM settings WHERE key='blocked_words' OR key BETWEEN 'blocked_words:01' AND 'blocked_words:19' ORDER BY key").all<{key:string;value:string}>()
    this.load(results[0]?.value,results.slice(1))
  }
  refresh(db:D1Database,now:number){
    if(now<this.refreshAt)return
    this.refreshAt=now+300000
    return db.prepare("SELECT json_extract(value,'$.version') AS v FROM settings WHERE key='blocked_words'")
      .first<number>('v').then(v=>{if(v&&v>this.list.version)return this.restore(db)})
      .catch(()=>{this.refreshAt=Date.now()+60000})
  }
  private enabled(term:string){
    const i=this.positions.get(term)
    return i!==undefined&&this.list.entries[i].enabled
  }
  private matches=(normalized:string)=>{
    if(!this.positions.size)return false
    const tokens=key(normalized).split(' ')
    for(let i=0;i<tokens.length;i++){
      let phrase=tokens[i]
      if(this.enabled(phrase))return true
      if(!this.starts.has(phrase))continue
      for(let j=i+1;j<tokens.length&&j<i+8;j++){
        phrase+=' '+tokens[j]
        if(phrase.length>80)break
        if(this.enabled(phrase))return true
      }
    }
    return false
  }
  blocked(text:string){return unsafe(text,this.matches)}
  page(page=1,query=''){
    const {entries,version}=this.list
    const q=key(normalize(query))
    const matches=q?entries.filter(e=>e.term.includes(q)):entries
    const pages=Math.max(1,Math.ceil(matches.length/pageSize))
    page=Math.min(page,pages)
    return {version,total:entries.length,page,pages,entries:matches.slice((page-1)*pageSize,page*pageSize)}
  }
  async admin(req:Request,db:D1Database,maxLength:number){
    const current=this.list.entries
    if(req.method==='GET'){
      if(new URL(req.url).search==='?export=1'){
        return new Response(current.map(e=>(e.enabled?'':'#disabled\t')+e.term).join('\n'),{headers:{
          'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="blocked-words.txt"','Cache-Control':'no-store'
        }})
      }
      return Response.json(this.page())
    }
    if(req.method!=='POST')return reject(405)
    const input=await body(req,160000)
    if(!input||typeof input.text!=='string'||Object.keys(input).length!==3)return reject(400)
    const {action,text,version}=input
    if(action==='page'){
      if(!Number.isInteger(input.page)||input.page<1||input.page>200||text.length>80)return reject(400)
      return Response.json(this.page(input.page,text))
    }
    if(version!==this.list.version)return reject(409)
    if(action==='test'){
      if(!text.trim()||text.length>maxLength)return reject(400)
      return Response.json({blocked:this.blocked(text)})
    }
    const entries=current.slice()
    const changed=new Set<string>()
    const dirty=new Set([0])
    let position=current.length
    if(action==='add'){
      const lines=text.split(/[\r\n,]+/).filter((s:string)=>s.trim())
      if(!lines.length||lines.length>chunk)return reject(400)
      for(const line of lines){
        const enabled=!line.startsWith('#disabled\t')
        const term=key(normalize(enabled?line:line.slice(10)))
        if(!term||term.length>80||term.split(' ').length>8)return reject(400)
        if(this.positions.has(term)||changed.has(term))continue
        if(entries.length>=10000)return reject(400)
        dirty.add(Math.floor(entries.length/chunk))
        entries.push({term,enabled})
        changed.add(term)
      }
    }else{
      const i=this.positions.get(text)
      if(i===undefined||!['delete','enable','disable'].includes(action))return reject(400)
      position=i
      dirty.add(Math.floor(i/chunk))
      if(action==='delete'){
        const last=entries.pop()!
        dirty.add(Math.floor(entries.length/chunk))
        if(i<entries.length)entries[i]=last
      }else{
        if(entries[i].enabled===(action==='enable'))return reject(409)
        entries[i]={term:text,enabled:action==='enable'}
      }
      changed.add(text)
    }
    if(!changed.size)return Response.json({changed:0})
    const next={version:version+1,entries}
    await db.batch([
      ...Array.from(dirty,i=>{
        const part=entries.slice(i*chunk,(i+1)*chunk)
        if(i&&!part.length)return db.prepare('DELETE FROM settings WHERE key=?').bind(chunkKey(i))
        const value=i?part:{version:next.version,total:entries.length,entries:part}
        return db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').bind(i?chunkKey(i):'blocked_words',JSON.stringify(value))
      }),
      db.prepare('INSERT INTO moderation_actions VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),req.headers.get('x-actor'),
        'words-'+action,JSON.stringify({version:next.version,terms:[...changed]}),Date.now())
    ])
    this.list=next
    if(action==='add'){
      for(let i=position;i<entries.length;i++)this.index(entries[i],i)
    }else{
      this.prefix(current[position],-1)
      if(action==='delete'){
        this.positions.delete(text)
        if(position<entries.length)this.positions.set(entries[position].term,position)
      }else this.index(entries[position],position)
    }
    return Response.json({changed:changed.size})
  }
}

import {useEffect,useRef,useState} from 'react'
import type {Message} from './chat-service'

type Copy={id:string;time:number;messages:Message[]}
const day=86400000
// A single read/write transaction serializes saves across tabs. Deletion retains
// only a timestamp and random local key until the rolling limit expires.
export function copies(change?:Message[]|string){
  return new Promise<Copy[]|null>((resolve,reject)=>{
    const open=indexedDB.open('shec-strangers-local',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('copies',{keyPath:'id'})
    open.onerror=()=>reject()
    open.onblocked=()=>reject()
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction('copies','readwrite')
      const store=tx.objectStore('copies')
      const all=store.getAll()
      let result:Copy[]|null=[]
      all.onsuccess=()=>{
        const now=Date.now()
        const recent:Copy[]=[]
        for(const row of all.result as Copy[]){
          if(row.time<=now-day||row.time>now){store.delete(row.id);continue}
          if(change===row.id){row.messages=[];store.put(row)}
          recent.push(row)
        }
        if(Array.isArray(change)){
          if(recent.length>=5){result=null;return}
          // Whitelist visible fields. No server room or session identifiers.
          const messages=change.map(({id,time,mine,text,reply,myReaction,theirReaction})=>({id,time,mine,text,reply,myReaction,theirReaction}))
          const row={id:crypto.randomUUID(),time:now,messages}
          store.add(row)
          recent.push(row)
        }
        result=recent.filter(r=>r.messages.length).sort((a,b)=>b.time-a.time)
      }
      tx.oncomplete=()=>{db.close();resolve(result)}
      tx.onabort=()=>{db.close();reject()}
    }
  })
}

export function SavedChats({t}:{t:(bn:string,en:string)=>string}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [items,set]=useState<Copy[]>([])
  const [failed,fail]=useState(false)
  async function refresh(id?:string){
    try{
      const rows=await copies(id)
      if(dialog.current?.open){set(rows??[]);fail(false)}
    }catch{set([]);fail(true)}
  }
  useEffect(()=>{
    void refresh()
    const visible=()=>{if(!document.hidden)void refresh()}
    document.addEventListener('visibilitychange',visible)
    return ()=>document.removeEventListener('visibilitychange',visible)
  },[])
  useEffect(()=>{
    if(!items.length)return
    const timer=setTimeout(()=>void refresh(),Math.max(0,items.at(-1)!.time+day-Date.now()+1))
    return ()=>clearTimeout(timer)
  },[items])
  const label=t('সংরক্ষিত চ্যাট','Saved Chats')
  return <>
    <button onClick={()=>{dialog.current?.showModal();void refresh()}}>{label}</button>
    <dialog ref={dialog} aria-label={label} className="saved" onClose={()=>set([])}>
      <div className="flex justify-between items-center"><h2 className="font-semibold">{label}</h2>
        <button className="pill" onClick={()=>dialog.current?.close()}>{t('বন্ধ করুন','Close')}</button></div>
      <p className="my-3">{t('শুধু এই ব্রাউজারে ২৪ ঘণ্টা থাকে।','Available in this browser for 24 hours.')}</p>
      {failed?t('ব্রাউজার স্টোরেজ পাওয়া যায়নি।','Browser storage unavailable.'):!items.length?t('কোনো চ্যাট নেই।','No saved chats.'):items.map(c=><details key={c.id}>
        <summary>{new Date(c.time).toLocaleString(t('bn','en'))} · {c.messages.length} {t('বার্তা','messages')}</summary>
        {c.messages.map(m=><div key={m.id} className="my-3">
          <strong>{m.mine?t('আপনি','You'):t('অপরিচিত','Stranger')}</strong> · {new Date(m.time).toLocaleTimeString(t('bn','en'))}
          {m.reply&&<blockquote>↳ {c.messages.find(x=>x.id===m.reply)?.text.slice(0,90)??'…'}</blockquote>}
          <p dir="auto">{m.text}</p>{m.myReaction}{m.theirReaction}
        </div>)}
        <button className="pill" onClick={()=>{if(confirm(t('চ্যাটটি মুছবেন?','Delete this saved chat?')))void refresh(c.id)}}>{t('মুছুন','Delete')}</button>
      </details>)}
    </dialog>
  </>
}

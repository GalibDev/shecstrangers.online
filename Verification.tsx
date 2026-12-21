import {useEffect,useRef,useState} from 'react'

type Turnstile={render:(host:HTMLElement,options:Record<string,unknown>)=>string;remove:(id:string)=>void}
declare global { interface Window {turnstile?:Turnstile} }
let script:Promise<void>|undefined
function loadWidget(){
  return script??=new Promise<void>((resolve,reject)=>{
    const tag=document.createElement('script')
    tag.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    tag.onload=()=>resolve()
    tag.onerror=()=>{script=undefined;reject()}
    document.head.append(tag)
  })
}
export function Verification({t,consent,start}:{t:(bn:string,en:string)=>string;consent:boolean;start:()=>void}){
  const [token,setToken]=useState('')
  const [status,setStatus]=useState<'loading'|'test'|'widget'|'failed'|'suspended'|'capacity'|'locked'>('loading')
  const [attempt,retry]=useState(0)
  const [busy,setBusy]=useState(false)
  const host=useRef<HTMLDivElement>(null)
  const lang=t('bn','en')
  useEffect(()=>{
    let active=true,id=''
    setToken('')
    setStatus('loading')
    async function setup(){
      const res=await fetch('/api/verification',{method:'POST'})
      if(!active)return
      if(!res.ok){setStatus(res.status===503?'locked':'failed');return}
      const data=await res.json()
      if(!active)return
      if(data.test){setToken(data.test);setStatus('test');return}
      await loadWidget()
      if(!active)return
      setStatus('widget')
      const fail=()=>{if(active){setToken('');setStatus('failed')}}
      id=window.turnstile!.render(host.current!,{sitekey:data.sitekey,action:'match',size:'flexible',language:lang==='bn'?'auto':'en',
        callback:(value:string)=>{if(active)setToken(value)},'expired-callback':fail,'error-callback':fail})
    }
    setup().catch(()=>{if(active)setStatus('failed')})
    return ()=>{active=false;if(id)window.turnstile?.remove(id)}
  },[attempt,lang])
  async function submit(){
    if(!consent||!token||busy)return
    setBusy(true)
    try{
      const res=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,consent})})
      if(res.status===423){setToken('');setStatus('suspended');return}
      if(res.status===429||res.status===503){setToken('');setStatus('capacity');return}
      if(res.status!==204)throw new Error()
      if(host.current)start()
    } catch {setStatus('failed');setToken('')}
    finally {setBusy(false)}
  }
  return <>
    <div className="mx-auto my-5 text-center text-sm text-stone-600">
      <div ref={host} className="mx-auto max-w-[320px]"/>
      {status==='test'&&t('স্থানীয় পরীক্ষা · টার্নস্টাইল পরীক্ষামূলক মোড','Local test · Turnstile simulation')}
      {status==='locked'&&t('চ্যাট ম্যাচিং এখনও চালু হয়নি।','Chat matching is not available yet.')}
      {status==='loading'&&<span role="status">{t('যাচাই লোড হচ্ছে…','Loading verification…')}</span>}
      {status==='suspended'&&<p role="alert">{t('নিয়মভঙ্গের কারণে এই ব্রাউজারে চ্যাট নিষিদ্ধ।','Chat access on this browser is suspended for a rule violation.')}</p>}
      {status==='capacity'&&<p role="alert">{t('এখন চ্যাট সীমিত। একটু পরে চেষ্টা করুন।','Chat capacity is limited. Please try again later.')} <button className="pill" onClick={()=>retry(attempt+1)}>{t('আবার চেষ্টা করুন','Retry')}</button></p>}
      {status==='failed'&&<button className="pill mx-auto" onClick={()=>retry(attempt+1)}>{t('যাচাই ব্যর্থ। আবার চেষ্টা করুন','Verification failed. Retry')}</button>}
    </div>
    <button className="start" disabled={!consent||!token||busy} onClick={submit}>{t('এগিয়ে যান','Continue')} →</button>
  </>
}

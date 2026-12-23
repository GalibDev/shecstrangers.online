import {useEffect,useRef,useState} from 'react'
import {Mic,Play,Square,X} from 'lucide-react'
import type {ChatService,Snapshot} from './chat-service'
import {effects,play,transform} from './voice-audio'
import './voice.css'

type Props={state:Snapshot;service:ChatService;t:(bn:string,en:string)=>string}
export function Voice({state,service,t}:Props){
  const [open,setOpen]=useState(false)
  const [error,setError]=useState(false)
  const voice=state.voice
  const active=voice==='active'
  const invite=voice==='invited'
  const dialog=useRef<HTMLDialogElement>(null)
  const last=state.clips?.at(-1)
  const [unread,setUnread]=useState(false)
  useEffect(()=>{if(last&&!last.mine)setUnread(true)},[last])
  useEffect(()=>{if(active)setOpen(true);else setUnread(false)},[active])
  const notice=t('দুজন রাজি হলেই ভয়েস পাঠানো যাবে। অডিওতে টেক্সট ফিল্টার চলে না। কণ্ঠ চেনা বা রেকর্ড করা সম্ভব।','Both must agree. Audio bypasses text filters. Your voice may be recognizable or recorded.')
  const stop=()=>{setError(!service.voice('stop'));setOpen(false)}
  return <div className="voice-bar">
    <button className="voice-trigger" onClick={()=>{
      setUnread(false)
      if(voice==='idle')dialog.current?.showModal()
      else setOpen(!open)
    }}><Mic size={16}/>{t('ভয়েস','Voice')} · Beta {unread?'●':''}</button>
    {voice==='idle'&&<dialog ref={dialog} aria-labelledby="voice-title">
      <strong id="voice-title">{t('ভয়েস চেঞ্জার','Voice changer')}</strong>
      <p>{notice}</p>
      <div className="voice-row">
        <button onClick={()=>dialog.current?.close()}>{t('বাতিল','Cancel')}</button>
        <button onClick={()=>{dialog.current?.close();setError(!service.voice('invite'))}}>{t('আমি রাজি · অনুরোধ পাঠান','I agree · Ask to share')}</button>
      </div>
    </dialog>}
    {(invite||voice==='sent')&&<div role="status">
      <p>{invite?t('অপরজন ভয়েস মেসেজ পাঠাতে চান। ','Voice message request. ')+notice:t('সম্মতির অপেক্ষায়…','Waiting for consent…')}</p>
      <div className="voice-row">
        {invite&&<button onClick={()=>setError(!service.voice('accept'))}>{t('রাজি','Accept')}</button>}
        <button onClick={stop}>{invite?t('না','Decline'):t('বাতিল','Cancel')}</button>
      </div>
    </div>}
    {active&&open&&<Recorder state={state} service={service} t={t}/>}
    {active&&<button onClick={stop}>{t('ভয়েস বন্ধ','Disable voice')}</button>}
    {(state.voiceError||error)&&<p role="alert">{t('এখন সম্ভব নয়। মিনিটে সর্বোচ্চ ৩টি বার্তা। পরে চেষ্টা করুন।','Unavailable or rate limited. Up to 3 clips per minute. Try later.')}</p>}
  </div>
}

function Recorder({state,service,t}:Props){
  const [mode,setMode]=useState<'idle'|'asking'|'recording'|'draft'>('idle')
  const [seconds,setSeconds]=useState(0)
  const [effect,setEffect]=useState(0)
  const [failure,setFailure]=useState(false)
  const [playing,setPlaying]=useState('')
  const audio=useRef<AudioContext|null>(null)
  const player=useRef<AudioBufferSourceNode|null>(null)
  const recorder=useRef<AudioWorkletNode|null>(null)
  const stream=useRef<MediaStream|null>(null)
  const draft=useRef<Float32Array|null>(null)
  const timer=useRef<number>(0)
  const version=useRef(0)
  const lang=t('bn','en')==='bn'?0:1

  function release(){
    clearInterval(timer.current)
    recorder.current?.disconnect()
    recorder.current=null
    stream.current?.getTracks().forEach(track=>track.stop())
    stream.current=null
  }
  function silence(){
    if(player.current){player.current.onended=null;player.current.stop();player.current=null}
    setPlaying('')
  }
  function clear(){
    version.current++
    release()
    silence()
    draft.current=null
    setMode('idle')
    setSeconds(0)
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden)clear()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',clear)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',clear)
      clear()
      void audio.current?.close()
    }
  },[])
  function context(){
    const ctx=audio.current??=new AudioContext()
    void ctx.resume().catch(()=>setFailure(true))
    return ctx
  }
  function listen(key:string,clip:string){
    silence()
    if(playing===key)return
    try{
      const source=player.current=play(context(),clip)
      setPlaying(key)
      source.onended=()=>setPlaying('')
    }catch{setFailure(true)}
  }
  async function start(){
    clear()
    setFailure(false)
    const current=version.current
    setMode('asking')
    try{
      const ctx=context()
      const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false})
      if(current!==version.current){mic.getTracks().forEach(track=>track.stop());return}
      stream.current=mic
      await ctx.audioWorklet.addModule('/voice-capture.js')
      if(current!==version.current)return
      const node=recorder.current=new AudioWorkletNode(ctx,'voice-capture')
      const data=new Float32Array(ctx.sampleRate*15)
      let n=0
      node.port.onmessage=({data:chunk})=>{
        if(current!==version.current||node!==recorder.current)return
        data.set(chunk.samples,n)
        n+=chunk.samples.length
        if(chunk.done){
          release()
          if(n<ctx.sampleRate*.31){clear();setFailure(true);return}
          draft.current=data.subarray(0,n)
          setSeconds(Math.ceil(n/ctx.sampleRate))
          setMode('draft')
        }
      }
      ctx.createMediaStreamSource(mic).connect(node)
      node.connect(ctx.destination)
      const began=performance.now()
      timer.current=window.setInterval(()=>{
        const elapsed=(performance.now()-began)/1000
        setSeconds(Math.min(15,Math.floor(elapsed)))
        if(elapsed>=15){mic.getTracks().forEach(track=>track.stop());node.port.postMessage('stop')}
        if(elapsed>16){clear();setFailure(true)}
      },100)
      setMode('recording')
    }catch{if(current===version.current){clear();setFailure(true)}}
  }
  const encode=()=>transform(draft.current!,audio.current!.sampleRate,effect)
  return <div className="voice-panel">
    <div className="voice-row">
      {mode==='idle'&&<button onClick={start}><Mic size={16}/>{t('রেকর্ড','Record')} · 15s</button>}
      {mode==='asking'&&<p>{t('মাইক্রোফোনের অনুমতি দিন','Allow microphone access')}</p>}
      {mode==='recording'&&<button onClick={()=>recorder.current?.port.postMessage('stop')}><Square size={14}/>{t('থামান','Stop')} {seconds}/15</button>}
      {mode==='draft'&&<>
        <select aria-label={t('কণ্ঠ','Effect')} value={effect} onChange={e=>{silence();setEffect(Number(e.target.value))}}>
          {effects.map((item,i)=><option key={i} value={i}>{item[lang]}</option>)}
        </select>
        <button onClick={()=>listen('preview',encode())}>{playing==='preview'?t('থামান','Stop'):t('শুনুন','Preview')} · {seconds}s</button>
        <button onClick={()=>{if(service.clip(effect,encode()))clear();else setFailure(true)}}>{t('পাঠান','Send voice')}</button>
      </>}
      {mode!=='idle'&&<button aria-label={t('মুছুন','Discard')} onClick={clear}><X size={17}/></button>}
    </div>
    {failure&&<p role="alert">{t('মাইক্রোফোন, অনুমতি ও সংযোগ পরীক্ষা করুন। অন্তত ১ সেকেন্ড বলুন।','Check microphone access and connection. Record at least one second.')}</p>}
    {mode==='idle'&&state.clips?.slice().reverse().map(c=>{
      const key=String(c.mine)+c.seq
      return <button className="voice-play" key={key} onClick={()=>listen(key,c.audio)}>
        {playing===key?<Square size={14}/>:<Play size={15}/>}
        {c.mine?t('আপনি','You'):t('অপরজন','Stranger')} · {effects[c.effect][lang]} · {Math.ceil(c.audio.length/10667)}s
      </button>
    })}
  </div>
}

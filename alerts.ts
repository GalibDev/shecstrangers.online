import {useEffect,useRef,useState} from 'react'

const key='shec-strangers:alerts'
function enabled(){
  try{return Notification.permission==='granted'&&localStorage.getItem(key)==='on'}
  catch{return false}
}
let registration:Promise<ServiceWorkerRegistration>|undefined
function register(){
  return registration??=navigator.serviceWorker.register('/message-alerts.js')
    .then(()=>navigator.serviceWorker.ready).catch(error=>{registration=undefined;throw error})
}

const soundKey='shec-strangers:message-sound'
function soundEnabled(){
  try{return localStorage.getItem(soundKey)!=='off'}catch{return true}
}

export function useAlerts(){
  const [sound,setSound]=useState(soundEnabled)
  const audible=useRef(sound)
  const audio=useRef<AudioContext|null>(null)
  function unlock(){
    if(!audible.current)return
    try{
      const ctx=audio.current??=new AudioContext()
      if(ctx.state!=='running')void ctx.resume().catch(()=>{})
    }catch{/* Browser audio may be unavailable. */}
  }
  useEffect(()=>{
    audible.current=sound
    window.addEventListener('click',unlock)
    window.addEventListener('keydown',unlock)
    return ()=>{
      window.removeEventListener('click',unlock)
      window.removeEventListener('keydown',unlock)
      audible.current=false
      void audio.current?.close().catch(()=>{})
      audio.current=null
    }
  },[])
  function chime(){
    if(!audible.current)return
    unlock()
    const ctx=audio.current
    if(!ctx)return
    try{
      const tone=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime
      tone.frequency.setValueAtTime(660,now)
      tone.frequency.exponentialRampToValueAtTime(880,now+.065)
      gain.gain.setValueAtTime(0,now)
      gain.gain.linearRampToValueAtTime(.075,now+.012)
      gain.gain.exponentialRampToValueAtTime(.0001,now+.24)
      tone.connect(gain).connect(ctx.destination)
      tone.start(now)
      tone.stop(now+.25)
    }catch{/* Sound must never interrupt chat. */}
  }
  function toggleSound(){
    const next=!audible.current
    audible.current=next
    setSound(next)
    try{localStorage.setItem(soundKey,next?'on':'off')}catch{/* Session only. */}
    if(next)chime()
  }
  const [on,setOn]=useState(enabled)
  const [pending,setPending]=useState(false)
  const [failed,setFailed]=useState(false)
  const active=useRef(on)
  async function toggle(){
    setFailed(false)
    setPending(true)
    try{
      if(active.current){
        active.current=false
        setOn(false)
        localStorage.removeItem(key)
        return
      }
      if(!('Notification' in window)||!('serviceWorker' in navigator)||
        await Notification.requestPermission()!=='granted'){setFailed(true);return}
      await register()
      localStorage.setItem(key,'on')
      active.current=true
      setOn(true)
    }catch{setFailed(true)}
    finally{setPending(false)}
  }
  async function notify(invitation=false){
    if(!invitation)chime()
    if(!active.current||!enabled()||(!document.hidden&&document.hasFocus()))return
    try{
      const worker=await register()
      if(active.current&&enabled()&&(document.hidden||!document.hasFocus()))
        worker.active?.postMessage({type:'incoming',invitation,bn:document.documentElement.lang==='bn'})
    }catch{setFailed(true)}
  }
  return {sound,toggleSound,on,pending,failed,toggle,notify}
}

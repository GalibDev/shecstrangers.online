import {useRef,useState} from 'react'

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

export function useAlerts(){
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
    if(!active.current||!enabled())return
    try{
      const worker=await register()
      if(active.current&&enabled()&&(document.hidden||!document.hasFocus()))
        worker.active?.postMessage({type:'incoming',invitation,bn:document.documentElement.lang==='bn'})
    }catch{setFailed(true)}
  }
  return {on,pending,failed,toggle,notify}
}

import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Check,Link2,Share2,X} from 'lucide-react'

// Never derive a share payload from the current location or chat state.
const url='https://shecstrangers.online'
const icons={
  whatsapp:'M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2ZM8 6.7c.4 0 .6.1.8.5l1 2.3c.2.4-.3 1-1 1.7a8 8 0 0 0 4.1 3.6l1.2-1.4c.2-.2.4-.3.8-.1l2.2 1.1c.3.2.3.4.3.7-.1 1.7-1.5 2.5-3 2.3-3.8-.6-8-4.6-8.1-8.1 0-1.1.8-2.6 1.7-2.6Z',
  facebook:'M22 12A10 10 0 1 0 10.4 21.9v-7H8V12h2.4V9.8c0-2.5 1.5-4 3.9-4l2.3.2v2.5h-1.4c-1.3 0-1.7.8-1.7 1.6V12h3l-.5 2.9h-2.5v7A10 10 0 0 0 22 12Z',
  messenger:'M12 2C6.3 2 2 6.2 2 11.7c0 3.1 1.4 5.8 3.8 7.6V22l3.4-1.8c.9.3 1.8.4 2.8.4 5.7 0 10-4.1 10-9S17.7 2 12 2ZM5.7 15l4.6-5.3 3.5 2.5 4.5-2.5-4.6 5.2-3.5-2.5Z'
}
function Icon({name}:{name:keyof typeof icons}){
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path fillRule="evenodd" d={icons[name]}/></svg>
}

export function Share({t}:{t:(bn:string,en:string)=>string}){
  const trigger=useRef<HTMLButtonElement>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const [open,setOpen]=useState(false)
  const [feedback,setFeedback]=useState<'copied'|'manual'|'failed'>()
  const timer=useRef<number>(0)
  const text=t('একই ক্যাম্পাস, নতুন পরিচয়! SHEC Strangers-এ পরিচয় গোপন রেখে চ্যাট করুন।','Same Campus. New Connections. Join SHEC Strangers!')
  const data={text,url}
  const native=open&&typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare(data))
  useEffect(()=>{
    if(!open)return
    const panel=dialog.current!
    function place(){
      const rect=trigger.current!.getBoundingClientRect()
      panel.style.setProperty('--share-top',Math.max(8,rect.bottom+10)+'px')
      panel.style.setProperty('--share-right',Math.max(12,window.innerWidth-rect.right-12)+'px')
    }
    place()
    panel.showModal()
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place)
    return ()=>{
      clearTimeout(timer.current)
      window.removeEventListener('resize',place)
      window.removeEventListener('scroll',place)
    }
  },[open])
  async function copy(){
    clearTimeout(timer.current)
    try{
      await navigator.clipboard.writeText(url)
      setFeedback('copied')
      timer.current=window.setTimeout(()=>setFeedback(undefined),2200)
    }catch{setFeedback('manual')}
  }
  async function share(){
    try{await navigator.share(data)}
    catch(error){if((error as Error).name!=='AbortError')setFeedback('failed')}
  }
  return <>
    <button ref={trigger} className="share-trigger" aria-label={t('শেয়ার করুন','Share')} aria-haspopup="dialog"
      aria-expanded={open} onClick={()=>{setFeedback(undefined);setOpen(true)}}><Share2 size={20}/></button>
    {open&&createPortal(<dialog className="share-panel" ref={dialog} aria-labelledby="share-title" onClose={()=>setOpen(false)}
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}>
      <div>
        <div className="flex items-center justify-between">
          <h2 id="share-title">{t('শেয়ার করুন','Share SHEC Strangers')}</h2>
          <button className="share-close" aria-label={t('বন্ধ করুন','Close')} onClick={()=>dialog.current?.close()}><X size={19}/></button>
        </div>
        <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent(text+'\n'+url)}><Icon name="whatsapp"/>WhatsApp</a>
        <a target="_blank" rel="noopener noreferrer" href={'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url)}><Icon name="facebook"/>Facebook</a>
        {native&&<button onClick={share}><Icon name="messenger"/>{t('Messenger ও অন্যান্য','Messenger & more')}</button>}
        <button className="share-copy" onClick={copy}>{feedback==='copied'?<Check/>:<Link2/>}
          <span role="status">{feedback==='copied'?t('লিংক কপি হয়েছে','Link copied!'):t('লিংক কপি করুন','Copy Link')}</span>
        </button>
        {feedback==='manual'&&<input readOnly value={url} aria-label={t('লিংক নির্বাচন করে কপি করুন','Select and copy link')} onFocus={e=>e.target.select()}/>}
        {feedback==='failed'&&<p role="alert">{t('শেয়ার করা যায়নি। লিংক কপি করুন।','Sharing unavailable. Copy the link instead.')}</p>}
      </div>
    </dialog>,document.body)}
  </>
}

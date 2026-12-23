import {useEffect,useState} from 'react'

export function Duration({start,lang}:{start:number;lang:string}){
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    let timer:number
    function sync(){
      clearInterval(timer)
      if(document.hidden)return
      setNow(Date.now())
      timer=window.setInterval(()=>setNow(Date.now()),1000)
    }
    sync()
    document.addEventListener('visibilitychange',sync)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',sync)}
  },[])
  const seconds=Math.max(0,Math.floor((now-start)/1000))
  const parts=[Math.floor(seconds/60)%60,seconds%60]
  if(seconds>=3600)parts.unshift(Math.floor(seconds/3600))
  const text=parts.map(n=>String(n).padStart(2,'0')).join(':')
  return <time role="timer" aria-label={lang==='bn'?'চ্যাটের সময়':'Chat duration'} className="tabular-nums">
    {lang==='bn'?text.replace(/\d/g,n=>'০১২৩৪৫৬৭৮৯'[Number(n)]):text}
  </time>
}

export const gifts=[
  ['🌹','গোলাপ','Rose'],['☕','কফি','Coffee'],['🍫','চকলেট','Chocolate'],
  ['🧸','টেডি','Teddy'],['💐','ফুল','Bouquet'],['👑','মুকুট','Crown']
] as const

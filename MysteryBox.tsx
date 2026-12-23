import {useEffect,useRef,useState} from 'react'
import {Gift} from 'lucide-react'

const key='shec-strangers:daily-box'
const day=86400000
const today=()=>Math.floor((Date.now()+21600000)/day)
export const rewards=[
  ['🌹✨','বিশেষ গোলাপ','Rare Rose'],['🦋','প্রজাপতি','Butterfly'],
  ['👑✨','সোনার মুকুট','Golden Crown'],['🐼','মিষ্টি পান্ডা','Cute Panda'],
  ['🌌','গ্যালাক্সি থিম','Galaxy Theme']
] as const
let memory=''
function read(){
  let value=memory
  try{value=localStorage.getItem(key)||memory}catch{/* private browsing */}
  const [stamp,index]=value.split(':').map(Number)
  return stamp===today()&&rewards[index]?rewards[index]:undefined
}
export function useReward(){
  const [reward,setReward]=useState<ReturnType<typeof read>>()
  useEffect(()=>{
    const sync=()=>setReward(read())
    sync()
    const timer=setTimeout(sync,day-(Date.now()+21600000)%day+50)
    window.addEventListener('storage',sync)
    window.addEventListener('focus',sync)
    window.addEventListener('reward',sync)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('storage',sync)
      window.removeEventListener('focus',sync)
      window.removeEventListener('reward',sync)
    }
  },[reward])
  return reward
}
export function MysteryBox({en}:{en:boolean}){
  const reward=useReward()
  const dialog=useRef<HTMLDialogElement>(null)
  function open(){
    if(!read()){
      memory=today()+':'+Math.floor(Math.random()*rewards.length)
      try{localStorage.setItem(key,memory)}catch{/* tab only */}
      window.dispatchEvent(new Event('reward'))
    }
    dialog.current?.showModal()
  }
  return <>
    <button className="pill mx-auto mt-4 bg-[#ede9fe]" onClick={open}>
      {reward?<>{reward[0]} {reward[en?2:1]}</>:<><Gift size={19}/>{en?'Open daily mystery box':'আজকের মিস্ট্রি বক্স খুলুন'}</>}
    </button>
    <dialog ref={dialog} className="text-center" aria-labelledby="daily-title">
      <h2 id="daily-title" className="font-semibold">{en?'Daily mystery box':'আজকের মিস্ট্রি বক্স'}</h2>
      {reward&&<>
        <div className="daily-art" aria-hidden="true">{reward[0]}</div>
        <strong className="text-xl">{reward[en?2:1]}</strong>
        <p className="my-3">{reward[0]==='🌌'?(en?'Your starry chat background is active.':'চ্যাটে তারাভরা ব্যাকগ্রাউন্ড চালু হয়েছে।'):(en?'Send it from the chat menu → Send a gift.':'চ্যাট মেনু থেকে উপহার পাঠান চাপলে এটি পাবেন।')}</p>
      </>}
      <small>{en?'New reward at midnight, Dhaka time.':'ঢাকা সময় রাত ১২টায় নতুন পুরস্কার।'}</small>
      <form method="dialog"><button className="pill bg-[#ede9fe] mx-auto mt-4">{en?'Got it':'ঠিক আছে'}</button></form>
    </dialog>
  </>
}

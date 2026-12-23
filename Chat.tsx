import {MatchCard} from './MatchCard'
import {useReward,rewards} from './MysteryBox'
import {useGiftEffects} from './GiftEffects'
import {Duration,gifts} from './ChatExtras'
import {QuestionGame} from './QuestionGame'
import { useEffect, useRef, useState } from 'react'
import { House, Save, Flag, Ban, LogOut, Reply, Users, ShieldAlert, ShieldCheck, X, Smile, Send, FastForward, EllipsisVertical } from 'lucide-react'
import {copies} from './SavedChats'
import {Heart,Share2,UserPlus,Gift,Trophy,Sparkles,Gamepad2,Bell,Volume2,VolumeX,RefreshCw} from 'lucide-react'
import {useAlerts} from './alerts'
import {rounds,reactions} from './protocol'
import { chatService, type Message, type Snapshot } from './chat-service'
import './chat.css'

type Props = {
  t:(bn:string,en:string)=>string
  worldwide:boolean
  ids:string[]
  interests:string[]
  home:()=>void
  leave:()=>void
}
type Action = 'home'|'save'|'next'|'report'|'block'|'end'
const menuItems=[['home',House],['save',Save],['report',Flag],['block',Ban],['end',LogOut]] as const

const starters = [
  ['ক্লাস শেষে চা নাকি ফুচকা?', 'Tea or fuchka after class?'],
  ['আজকের দিনটা এক কথায় কেমন ছিল?', 'How would you describe today in one word?'],
  ['কোন গানটা ইদানীং বারবার শুনছ?', 'What song have you had on repeat lately?'],
  ['একদিনের জন্য শিক্ষক হলে কী করতে?', 'What would you do as a teacher for a day?'],
  ['ক্যাম্পাসের সবচেয়ে মজার স্মৃতি কী?', 'What’s your funniest campus memory?'],
  ['আগামীকাল ছুটি পেলে কী করবে?', 'How would you spend tomorrow if classes were cancelled?']
] as const

function Icebreaker({t,choose}:{t:Props['t'],choose:(text:string)=>void}) {
  const [index,setIndex]=useState(()=>Math.floor(Math.random()*starters.length))
  const [bn,en]=starters[index]
  const question=t(bn,en)
  return <div className="icebreaker">
    <button type="button" onClick={()=>choose(question)}>
      <Sparkles size={16}/><span><b>{t('আইস ব্রেকার','Ice Breaker')}</b> · {question}</span>
    </button>
    <button type="button" aria-label={t('অন্য প্রশ্ন','Another question')} onClick={()=>setIndex((index+1)%starters.length)}>
      <RefreshCw size={16}/>
    </button>
  </div>
}

export function Chat({t,worldwide,interests,ids,home,leave}:Props) {
  const [state,update] = useState<Snapshot>({status:'searching',messages:[],typing:false})
  const alerts=useAlerts()
  const {receive,effect}=useGiftEffects(state.status==='connected')
  const [party,setParty]=useState<number|'mutual'>()
  const [service] = useState(()=>chatService(update,alerts.notify,receive,setParty))
  useEffect(()=>{
    if(state.status!=='connected')setParty(undefined)
    else if(state.like==='mutual')setParty('mutual')
  },[state.like,state.status])
  useEffect(()=>{
    if(!party)return
    const id=setTimeout(()=>setParty(undefined),2600)
    return ()=>clearTimeout(id)
  },[party])
  const [draft,setDraft] = useState('')
  const [reply,setReply]=useState<Message>()
  const [target,select]=useState<number>()
  const [result,setResult]=useState('')
  const reward=useReward()
  const [cardScore,setCardScore]=useState<number>()
  const giftBox=useRef<HTMLDialogElement>(null)
  const friendBox=useRef<HTMLDialogElement>(null)
  const picker=useRef<HTMLDialogElement>(null)
  const hold=useRef<number>(0)
  const swipe=useRef<{x:number;y:number;id:number;node:HTMLDivElement}|null>(null)
  function release(){
    clearTimeout(hold.current)
    swipe.current?.node.style.removeProperty('translate')
    swipe.current=null
  }
  const [emoji,setEmoji] = useState(false)
  const [action,setAction] = useState<Action>('next')
  const modal = useRef<HTMLDialogElement>(null)
  const menu = useRef<HTMLDetailsElement>(null)
  const badge=useRef<HTMLButtonElement>(null)
  const warning=useRef<HTMLElement>(null)
  const [warningMode,setWarningMode]=useState<'toast'|'details'|'closed'>('closed')
  useEffect(()=>{
    setWarningMode(state.strike?'toast':'closed')
  },[state.strike,state.strikeEvent])
  useEffect(()=>{
    if(warningMode!=='toast')return
    const timer=window.setTimeout(()=>setWarningMode('closed'),5000)
    return ()=>clearTimeout(timer)
  },[warningMode,state.strikeEvent])
  useEffect(()=>{
    // On iOS a button tap can blur the summary before click, with no relatedTarget.
    function outside(event:Event){
      const panel=menu.current
      if(panel?.open&&!event.composedPath().includes(panel))panel.open=false
      if(warning.current&&!event.composedPath().includes(warning.current)&&
        badge.current&&!event.composedPath().includes(badge.current)){
        setWarningMode(mode=>mode==='details'?'closed':mode)
      }
    }
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('focusin',outside,true)
    return ()=>{
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('focusin',outside,true)
    }
  },[])
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const {status,messages,typing} = state
  const connected = status==='connected'
  const [invite,setInvite]=useState<'idle'|'sending'|'retry'>('idle')
  const tap=useRef<{x:number;y:number}|null>(null)
  useEffect(()=>{
    if(!connected||state.game||state.gameWait||state.gameUnavailable){
      setInvite('idle')
      return
    }
    if(invite!=='sending')return
    const timer=window.setTimeout(()=>setInvite('retry'),6000)
    return ()=>clearTimeout(timer)
  },[connected,state.game,state.gameWait,state.gameUnavailable,invite])
  function invitePlayer(){
    if(invite==='sending')return
    setInvite(service.game('invite')?'sending':'retry')
  }
  const language = t('bn','en')
  const preferences = {worldwide,interests:ids}
  const [initial] = useState(preferences)
  const suspended=!!state.strike&&state.strike>=3&&state.strike<=5
  useEffect(()=>{
    if(!connected){giftBox.current?.close();release();picker.current?.close();setReply(undefined)}
    if(status==='disconnected'||suspended)modal.current?.close()
    return release
  },[connected,status,suspended])
  function open(m:Message){
    release()
    select(m.id)
    picker.current?.showModal()
  }
  function quote(m:Message){
    picker.current?.close()
    setReply(m)
    input.current?.focus()
  }
  async function save(){
    try{
      const ok=await copies(messages)
      setResult(ok?t('চ্যাট সংরক্ষিত হয়েছে।','Chat saved.'):t('২৪ ঘণ্টায় সর্বোচ্চ ৫টি চ্যাট সেভ করতে পারেন।','Limit reached. Five saves per 24 hours.'))
    }catch{setResult(t('সেভ করা যায়নি। ব্রাউজার স্টোরেজ দেখুন।','Save failed. Check browser storage.'))}
  }
  useEffect(()=>{
    service.search(initial,history.state?.room)
    return ()=>service.close()
  },[service,initial])
  useEffect(()=>{
    const viewport=window.visualViewport
    const root=document.documentElement
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
      (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
    let frame=0,settle=0
    function resize(){
      if(document.hidden)return
      const height=viewport?.height??window.innerHeight
      if(height<=0)return
      const offset=viewport?.offsetTop??0
      if(ios&&viewport?.scale===1){
        // WebKit can retain the keyboard pan after restoring the full viewport.
        const editing=document.activeElement?.matches('input,textarea,[contenteditable="true"]')
        const available=window.innerHeight
        if(!editing||available-height<80){
          root.style.removeProperty('--vh')
          root.style.removeProperty('--top')
          if(!editing&&window.scrollY>0)window.scrollTo(0,0)
          return
        }
        root.style.setProperty('--top',Math.max(0,Math.min(offset,available-height))+'px')
      }else root.style.setProperty('--top',offset+'px')
      root.style.setProperty('--vh',height+'px')
    }
    function queue(){
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(resize)
    }
    function restore(){
      queue()
      // Some iOS browsers finish keyboard animation after their final resize event.
      clearTimeout(settle)
      settle=window.setTimeout(queue,400)
    }
    const events=['focusin','focusout','pageshow','orientationchange','resize']
    resize()
    viewport?.addEventListener('resize',queue)
    viewport?.addEventListener('scroll',queue)
    if(ios){
      events.forEach(event=>window.addEventListener(event,restore))
      document.addEventListener('visibilitychange',restore)
    }
    return ()=>{
      viewport?.removeEventListener('resize',queue)
      viewport?.removeEventListener('scroll',queue)
      events.forEach(event=>window.removeEventListener(event,restore))
      document.removeEventListener('visibilitychange',restore)
      cancelAnimationFrame(frame)
      clearTimeout(settle)
      root.style.removeProperty('--vh')
      root.style.removeProperty('--top')
    }
  },[])
  useEffect(()=>{
    if(log.current) log.current.scrollTop=log.current.scrollHeight
  },[state.scores,messages.at(-1)?.id,typing,state.notice,state.rejected,status,state.strike,result,state.offer,state.invited])
  const labels = {
    expired:t('সেশনের সময় শেষ','Session expired'),
    searching:t('খোঁজা হচ্ছে…','Searching…'),connected:t('সংযুক্ত','Connected'),
    reconnecting:t('আবার সংযোগ করা হচ্ছে…','Reconnecting…'),
    disconnected:t('অপরজন চলে গেছেন','Stranger disconnected'),
    ended:t('চ্যাট শেষ হয়েছে','Chat ended'),error:t('সংযোগে সমস্যা','Connection error')
  }
  const actions = {home:t('হোমে ফিরুন','Back to Home'),save:t('চ্যাট সেভ করুন','Save Chat'),next:t('পরবর্তী','Next'),report:t('রিপোর্ট','Report'),block:t('ব্লক','Block'),end:t('চ্যাট শেষ করুন','End chat')}
  function reset() {
    setDraft('')
    setReply(undefined)
    setEmoji(false)
    if(menu.current) menu.current.open=false
  }
  function ask(key:Action) {
    if(menu.current) menu.current.open=false
    setEmoji(false)
    setAction(key)
    modal.current?.showModal()
  }
  function search() {
    reset()
    setResult('')
    service.search(preferences)
  }
  const region = worldwide?t('সারা বিশ্ব','Worldwide'):t('বাংলাদেশ','Bangladesh')
  const clock = new Intl.DateTimeFormat(language,{hour:'numeric',minute:'2-digit'})
  const level=state.strike??0
  const warningTitle=level===1?t('প্রথম সতর্কতা','First warning'):level===2?t('শেষ সতর্কতা','Final warning'):
    level===6?t('পর্যালোচনাধীন','Under review'):t('চ্যাট সাময়িক বন্ধ','Chat suspended')
  const durations=['','',t('১ ঘণ্টা','1 hour'),t('২৪ ঘণ্টা','24 hours'),t('৭ দিন','7 days')]
  const next=level===1?t('আর একবার নিয়ম ভাঙলে শেষ সতর্কতা, তারপর ১ ঘণ্টা চ্যাট বন্ধ থাকবে।','Another violation brings a final warning, then a 1-hour ban.'):
    level===6?t('স্থায়ী নিষেধাজ্ঞার জন্য পর্যালোচনায়। এক মিনিট পরে লিখুন।','Referred for permanent ban review. Wait one minute before sending.'):
    (suspended?t('নিষেধাজ্ঞার সময়কাল ','Suspended for ')+durations[level-1]+t('। ','. '):'')+
    (level===5?t('পরের বার স্থায়ী নিষেধাজ্ঞার জন্য পর্যালোচনা হবে।','Next violation triggers permanent ban review.'):
      t('আবার নিয়ম ভাঙলে '+durations[level]+' চ্যাট বন্ধ থাকবে।','Next ban lasts '+durations[level]+'.'))
  const timeline:(Message|{id:string;score:number})[]=[...messages]
  for(const item of [...(state.scores??[])].reverse()){
    const next=messages.findIndex(m=>m.id>item.after)
    timeline.splice(next<0?messages.length:next,0,item)
  }
  const current=messages.find(m=>m.id===target)
  const replyText=t('উত্তর দিন','Reply')
  const reactText=t('প্রতিক্রিয়া','React')
  const again=state.offer||status==='disconnected'||status==='ended'&&!state.notice&&!suspended?
    <div className="card max-w-sm mx-auto my-3">
      {state.invited?<div role="alert">
        <strong>{t('আগের চ্যাট সঙ্গী আবার কথা বলতে চান।','Your last chat partner wants to talk again.')}</strong>
        <div className="flex flex-wrap justify-center gap-2 mt-3">
          <button className="pill bg-[#DDD6FE]" onClick={()=>{reset();setResult('');service.again()}}>{t('গ্রহণ করুন','Accept')}</button>
          <button className="pill" onClick={service.decline}>{t('না, ধন্যবাদ','Decline')}</button>
        </div>
      </div>:<button className="pill w-full bg-[#DDD6FE] disabled:opacity-60" disabled={!state.offer||state.requested}
        onClick={()=>{reset();setResult('');service.again()}}>
        <RefreshCw size={17}/>{state.offer&&state.requested?t('অন্যজনের অপেক্ষায়…','Waiting for the other person…'):t('আবার কথা বলুন','Talk again')}
      </button>}
      <p className="mt-2" role="status">{state.offer
        ?t('নতুন ম্যাচ হওয়ার আগে এক মিনিটের মধ্যে দুজনই চাপলে আবার কথা বলতে পারবেন।','Both must tap within one minute, before either finds a new match.')
        :t('এই সঙ্গীর সঙ্গে আবার সংযোগের সুযোগ আর নেই।','This person is no longer available for a rematch.')}</p>
    </div>:null
  return <>
    {status==='searching' ? <main key="searching" className="searching text-center">
      {state.invited&&again}
      <div className="radar"><Users size={32}/></div>
      <h1 role="status">{t('আপনার জন্য একজন মানুষ খোঁজা হচ্ছে…','Looking for a stranger…')}</h1>
      {state.count!==undefined && <p className="mt-2">{state.count} {t("জন অনলাইনে","online")}</p>}
      <p className="mt-2">{[region,...interests].join(' · ')}</p>
      <p className="tip"><ShieldCheck/>{t('সবার সঙ্গে সম্মানজনক আচরণ করুন।','Treat everyone with respect.')}</p>
      <button className="pill mx-auto bg-white" onClick={leave}><X size={18}/>{t('খোঁজা বন্ধ করুন','Cancel search')}</button>
      {!state.invited&&again}
    </main> : <main key="room" className="room" onKeyDown={e=>{
      if(e.key==='Escape'&&warningMode!=='closed'){
        if(warning.current?.contains(e.target as Node))badge.current?.focus()
        setWarningMode('closed')
      }
    }}>
      <div className="peer card">
        <span className={connected?'bg-green-600':'bg-stone-400'}/>
        <div><strong>{t('অপরিচিত','Stranger')}</strong><p role="status">{labels[status]}{connected&&history.state?.started&&<> · <Duration start={history.state.started} lang={language}/></>}</p></div>
        {level>0&&<button ref={badge} type="button" className="strike-badge" data-level={level}
          aria-label={warningTitle+' '+level.toLocaleString(language)+'/'+t('৬','6')}
          aria-expanded={warningMode!=='closed'} aria-controls="strike-details"
          onClick={()=>setWarningMode(mode=>mode==='details'?'closed':'details')}>
          <ShieldAlert size={17} aria-hidden="true"/>{level.toLocaleString(language)}/{t('৬','6')}
        </button>}
        {connected&&!suspended&&!state.game&&<button type="button" className="game-invite"
          title={t('প্রশ্নের খেলা','Question Game')}
          aria-label={t('প্রশ্নের খেলার আমন্ত্রণ পাঠান','Invite to Question Game')}
          disabled={invite==='sending'}
          onPointerDown={e=>{
            if(e.pointerType==='touch'&&e.isPrimary){
              e.preventDefault()
              tap.current={x:e.clientX,y:e.clientY}
            }
          }}
          onPointerCancel={()=>{tap.current=null}}
          onPointerUp={e=>{
            const start=tap.current
            tap.current=null
            if(start&&e.pointerType==='touch'&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<12)invitePlayer()
          }}
          onClick={invitePlayer}>
          <Gamepad2 size={24} aria-hidden="true"/>
        </button>}
        {connected&&!suspended&&<button type="button" className="like-chat" aria-pressed={!!state.like}
          aria-label={state.like==='mutual'?t('দুজনই লাইক দিয়েছেন','Mutual like'):state.like?t('লাইক দিয়েছেন','Liked'):t('লাইক দিন','Like stranger')}
          disabled={!!state.like} onClick={()=>service.like()}>
          <Heart size={21} fill={state.like?'currentColor':'none'}/>{state.like==='mutual'&&<Heart size={13} fill="currentColor"/>}
        </button>}
        {connected&&!suspended&&<button className="friend-preview" type="button" aria-haspopup="dialog"
          aria-label={t('বন্ধু যোগ করুন','Add friend')} title={t('বন্ধু যোগ করুন','Add friend')}
          onClick={()=>friendBox.current?.showModal()}><UserPlus size={22} aria-hidden="true"/></button>}
        {!suspended&&<details ref={menu} onKeyDown={e=>{
          if(e.key==='Escape'){
            e.currentTarget.open=false
            e.currentTarget.querySelector('summary')?.focus()
          }
        }}>
          <summary aria-label={t('চ্যাট মেনু','Chat menu')}><EllipsisVertical/></summary>
          <div className="card">
            {connected&&<button onClick={()=>{
              if(menu.current)menu.current.open=false
              giftBox.current?.showModal()
            }}><Gift size={18}/>{t('উপহার পাঠান','Send a gift')}</button>}
            {menuItems.map(([key,Icon])=><button key={key}
              disabled={key==='save'?!messages.length:(key==='report'||key==='block')&&!connected}
              onClick={()=>ask(key)}><Icon size={18} aria-hidden="true"/>
              {key==='save'?t('এই ডিভাইসে চ্যাট সেভ করুন','Save chat on this device'):actions[key]}</button>)}
            <hr className="my-1 border-stone-200"/>
            <button role="switch" aria-checked={alerts.sound} onClick={alerts.toggleSound}>
              {alerts.sound?<Volume2 size={18} aria-hidden="true"/>:<VolumeX size={18} aria-hidden="true"/>}
              {t('মেসেজের শব্দ','Message sound')}
              <span className="alert-switch" aria-hidden="true"/>
            </button>
            <button role="switch" aria-checked={alerts.on} aria-disabled={alerts.pending} onClick={alerts.pending?undefined:alerts.toggle}>
              <Bell size={18} aria-hidden="true"/>{t('বার্তার নোটিফিকেশন','Message alerts')}
              <span className="alert-switch" aria-hidden="true"/>
            </button>
            {alerts.failed&&<p role="alert" className="p-2">{t('ব্রাউজারে নোটিফিকেশনের অনুমতি ও সুবিধা আছে কি না দেখুন।','Check notification permissions and browser support.')}</p>}
          </div>
        </details>}
      </div>
      {connected&&!state.game&&!state.gameWait&&!state.gameUnavailable&&invite!=='idle'&&<p role="status" className="tip">
        {invite==='sending'?t('আমন্ত্রণ পাঠানো হচ্ছে…','Sending invitation…'):t('আমন্ত্রণ নিশ্চিত হয়নি। আবার চাপুন।','Invitation not confirmed. Tap again.')}
      </p>}
      {connected&&state.gameUnavailable&&<p role="status" className="tip">{t('অপরজনের পেজে গেমের সাপোর্ট নিশ্চিত হয়নি। তাঁকে পেজ রিফ্রেশ করতে বলুন, তারপর আবার চাপুন।','Game support unconfirmed. Ask your partner to refresh, then tap again.')}</p>}
      {connected&&state.gameWait&&<p role="status" className="tip">{t('আবার আমন্ত্রণ পাঠাতে আগের আমন্ত্রণের পর ৩০ সেকেন্ড অপেক্ষা করুন।','Allow 30 seconds between game invites.')}</p>}
      {connected&&state.game&&<QuestionGame game={state.game} t={t} send={service.game}/>}
      <div className={reward?.[0]==='🌌'?'messages galaxy':'messages'} ref={log} role="log" tabIndex={0} aria-label={t('চ্যাট বার্তা','Chat messages')}>
        <p className="tip"><ShieldCheck size={18}/>{t('নাম, ফোন নম্বর বা ঠিকানা শেয়ার করবেন না।','Keep your name, number and address private.')}</p>
        {timeline.map(m=>'score' in m?<div key={m.id} className="game-score">
          <strong><Trophy size={16} aria-hidden="true"/>{t('খেলা শেষ','Game complete')} · {(m.score*100/rounds).toLocaleString(language)}% {t('মিল','match')}</strong>
          <p>{m.score.toLocaleString(language)}/{rounds.toLocaleString(language)} {t('প্রশ্নে পছন্দ মিলেছে','answers matched')}</p>
          <button type="button" onClick={()=>setCardScore(m.score)}><Share2 size={15}/>{t('ফলাফল শেয়ার','Share result')}</button>
          {connected&&!state.game&&!state.gameUnavailable&&m.id===state.scores?.at(-1)?.id&&
            <button type="button" disabled={invite==='sending'} onClick={invitePlayer}>
              <RefreshCw size={14} aria-hidden="true"/>{t('আবার খেলুন','Play again')}
            </button>}
        </div>:<div key={m.id} className={m.mine?'bubble mine':'bubble'}
          onPointerDown={e=>{
            release()
            if(!connected||e.pointerType==='mouse'||!e.isPrimary||(e.target as Element).closest('button'))return
            swipe.current={x:e.clientX,y:e.clientY,id:e.pointerId,node:e.currentTarget}
            hold.current=window.setTimeout(()=>open(m),480)
          }}
          onPointerMove={e=>{
            const start=swipe.current
            if(!start||start.id!==e.pointerId)return
            const dx=(e.clientX-start.x)*(m.mine?-1:1)
            const dy=Math.abs(e.clientY-start.y)
            if(Math.hypot(dx,dy)<10)return
            clearTimeout(hold.current)
            if(dx<dy*1.5)return release()
            start.node.style.translate=Math.min(dx,60)*(m.mine?-1:1)+'px'
          }}
          onPointerCancel={release}
          onPointerUp={e=>{
            const start=swipe.current
            release()
            if(!connected||!start||start.id!==e.pointerId||start.node!==e.currentTarget)return
            const dx=(e.clientX-start.x)*(m.mine?-1:1)
            if(dx>=48&&dx>Math.abs(e.clientY-start.y)*1.5)quote(m)
          }}
          onContextMenu={e=>{if(connected){e.preventDefault();open(m)}}}>
          {m.reply&&<blockquote>{messages.find(q=>q.id===m.reply)?.text.slice(0,100)??t('বার্তাটি আর নেই','Message unavailable')}</blockquote>}
          <p dir="auto" className={[...gifts,...rewards].some(([icon])=>m.text==='🎁 '+icon)?'gift-message':undefined}>{m.text}</p>
          <small>{clock.format(m.time)} {m.mine && (m.seen?t('দেখেছেন','Seen ✓✓'):m.delivered?t('পৌঁছেছে','Delivered'):'')}</small>
          {(m.myReaction||m.theirReaction)&&<div className="text-sm">
            {m.myReaction&&<span aria-label={t('আপনি','You')+' '+m.myReaction}>{m.myReaction}</span>}
            {m.theirReaction&&<span aria-label={t('অপরিচিত','Stranger')+' '+m.theirReaction}>{m.theirReaction}</span>}
          </div>}
          {connected&&<div className="message-tools">
            <button aria-label={replyText} onClick={()=>quote(m)}><Reply size={16}/></button>
            <button aria-label={reactText} onClick={()=>open(m)}><Smile size={16}/></button>
          </div>}
        </div>)}
        {state.notice&&state.notice!=='unsafe'&&<p role="status" className="tip">{{
          capacity:t('এখন চ্যাটের জায়গা খালি নেই। একটু পরে চেষ্টা করুন।','Chat is at capacity. Please try again later.'),
          reported:t('রিপোর্ট জমা হয়েছে।','Report submitted.'),blocked:t('এই সেশনটি ব্লক করা হয়েছে।','Session blocked.'),
          moderation:t('অনুরোধ সম্পন্ন হয়নি। পরে চেষ্টা করুন।','Action failed. Try again later.')
        }[state.notice]}</p>}
        {state.rejected && <p role="alert">{t("বার্তা পাঠানো যায়নি। একটু পরে চেষ্টা করুন।","Message rejected. Please wait and try again.")}</p>}
        {typing && <p className="text-sm text-stone-600">•••　{t('অপরজন লিখছেন…','Stranger is typing…')}</p>}
        {!connected && <div className="text-center my-6">
          <p>{labels[status]}</p>
          {status==='error' && <button className="pill mx-auto mt-2" onClick={search}>{t('আবার চেষ্টা করুন','Try again')}</button>}
          {again}
          {status==='disconnected'||state.offer?<div className="flex flex-wrap gap-2 justify-center mt-3">
            <button className="pill bg-white" onClick={home}>{t('হোম','Home')}</button>
            <button className="pill bg-[#DDD6FE]" onClick={search}>{t('নতুন চ্যাট','New Chat')}</button>
            <button className="pill bg-white" disabled={!messages.length} onClick={()=>ask('save')}>{actions.save}</button>
          </div>:<button className="mx-auto p-3 underline" onClick={leave}>{t('ফিরে যান','Go back')}</button>}
        </div>}
        {result&&<p role="status" className="mt-2 text-center">{result}</p>}
      </div>
      {emoji && connected && <div className="flex justify-around py-2 text-xl">
        {['🙂','😂','❤️','👍','👋','😊'].map(icon=><button key={icon} onClick={()=>{setDraft((draft+icon).length<=1000?draft+icon:draft);setEmoji(false);input.current?.focus()}}>{icon}</button>)}
      </div>}
      {connected&&reply&&<div className="quote-row">
        <blockquote>{reply.mine?t('আপনি','You'):t('অপরিচিত','Stranger')} · {reply.text.slice(0,100)}</blockquote>
        <button aria-label={t('উত্তর বাতিল','Cancel reply')} onClick={()=>setReply(undefined)}><X size={18}/></button>
      </div>}
      {level>0&&warningMode!=='closed'&&<div className="strike-anchor">
        <aside key={state.strikeEvent} ref={warning} id="strike-details" className="strike-panel" role="alert">
        <div><ShieldAlert size={17} aria-hidden="true"/><strong>{warningTitle}</strong>
          <b>{level.toLocaleString(language)}/{t('৬','6')}</b>
          <button type="button" aria-label={t('সতর্কতা বন্ধ করুন','Close warning')}
            onClick={()=>{setWarningMode('closed');badge.current?.focus()}}><X size={18}/></button></div>
        <p>{t('বার্তা পাঠানো হয়নি। গালাগালি, হয়রানি, ব্যক্তিগত তথ্য, লিংক বা স্প্যাম নিষিদ্ধ।','Message blocked. Remove profanity, harassment, personal details, links or spam.')} {next}</p>
        <div className="strike-meter" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i} className={i<level?'filled':''}/>)}</div>
        <small>{t('৩০ দিন নিয়ম মেনে চললে সতর্কতা রিসেট হবে।','Strikes reset after 30 days without a violation.')}</small>
        </aside></div>}
      {connected&&!draft&&!reply&&!emoji&&!state.game&&<Icebreaker t={t} choose={text=>{
        setDraft(text)
        input.current?.focus()
      }}/>}
      <form className="composer" onSubmit={e=>{
        e.preventDefault()
        if(!connected || !draft.trim()) return
        if(!service.send(draft.trim(),reply?.id)) return
        reset()
        input.current?.focus()
      }}>
        <button type="button" disabled={suspended||status==="expired"} onClick={()=>status==='ended'||status==='disconnected'?search():ask('next')}><FastForward size={16}/>{actions.next}</button>
        <div>
          <input maxLength={1000} ref={input} disabled={!connected} placeholder={t('বার্তা লিখুন…','Type a message…')} aria-label={t('বার্তা','Message')} autoComplete="off" value={draft} onChange={e=>{setDraft(e.target.value);service.typing()}}/>
          <button type="button" aria-label={t('ইমোজি','Emoji')} aria-expanded={emoji} disabled={!connected} onMouseDown={e=>e.preventDefault()} onClick={()=>setEmoji(!emoji)}><Smile size={20}/></button>
        </div>
        <button aria-label={t('পাঠান','Send')} disabled={!connected || !draft.trim()} onMouseDown={e=>e.preventDefault()}><Send size={19}/></button>
      </form>
    </main>}
    {effect}
    {party&&connected&&<div key={party} role="status" className="chat-party">
      <b aria-hidden="true">{party==='mutual'?'💞':'🔥'}</b>
      {party==='mutual'?t('দুজনই একে অপরকে লাইক দিয়েছেন!','You both liked each other!'):
        t('একসাথে '+party.toLocaleString('bn')+'টি মেসেজ! ',party+' messages together!')}
    </div>}
    {connected&&<dialog ref={friendBox} className="text-center" aria-labelledby="friend-title">
      <UserPlus className="mx-auto mb-3 rounded-full bg-[#ede9fe] p-3" size={52} aria-hidden="true"/>
      <h2 id="friend-title" className="text-lg font-semibold">{t('বন্ধু যোগ করার সুবিধা শিগগিরই আসছে!','Add friend · Coming soon!')}</h2>
      <form method="dialog"><button className="pill mx-auto mt-4 bg-[#ede9fe]">{t('ঠিক আছে','Got it')}</button></form>
    </dialog>}
    {cardScore!==undefined&&<MatchCard score={cardScore} bn={language==='bn'} close={()=>setCardScore(undefined)}/>}
    <dialog ref={giftBox} aria-labelledby="gift-title">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold" id="gift-title">{t('ভার্চুয়াল উপহার','Virtual gifts')}</h2>
        <button className="size-11" aria-label={t('বন্ধ করুন','Close')} onClick={()=>giftBox.current?.close()}><X size={18}/></button>
      </div>
      <p className="text-sm mb-3">{t('পাঠাতে একটি উপহারে চাপুন। সবগুলোই ফ্রি।','Tap a gift to send it. All gifts are free.')}</p>
      <div className="grid grid-cols-3 gap-2">
        {(reward&&reward[0]!=='🌌'?[reward,...gifts]:gifts).map(([icon,bn,en])=><button key={icon} className="rounded-xl py-3 bg-[#ede9fe] flex-col text-sm"
          disabled={!connected} onClick={()=>{
            if(service.send('🎁 '+icon))giftBox.current?.close()
          }}><span className="text-3xl" aria-hidden="true">{icon}</span>{t(bn,en)}</button>)}
      </div>
    </dialog>
    <dialog ref={picker} aria-label={reactText} className="react-picker">
      <div className="flex justify-between">
        <button className="pill" disabled={!current} onClick={()=>current&&quote(current)}>{replyText}</button>
        <button className="pill" aria-label={t('বন্ধ করুন','Close')} onClick={()=>picker.current?.close()}><X size={18}/></button>
      </div>
      <div className="flex flex-wrap justify-center mt-3">{reactions.map(icon=>
        <button key={icon} className="pill text-xl" disabled={!current} aria-pressed={current?.myReaction===icon} onClick={()=>{
          if(current)service.react(current.id,current.myReaction===icon?null:icon)
          picker.current?.close()
        }}>{icon}</button>)}</div>
    </dialog>
    <dialog ref={modal} aria-labelledby="action-title">
      <form onSubmit={e=>{
        e.preventDefault()
        modal.current?.close()
        reset()
        if(action==='home')home()
        else if(action==='save')void save()
        else if(action==='next') search()
        else if(action==='end')service.end()
        else {
          const form=new FormData(e.currentTarget)
          service.moderate(action,String(form.get('reason')||''),String(form.get('details')||''))
          e.currentTarget.reset()
        }
      }}>
        <h2 id="action-title" className="font-semibold text-xl">{actions[action]}</h2>
        {action==='report' ? <><select required name="reason" aria-label={t('কারণ','Reason')} className="my-4 w-full border rounded-xl p-3">
          <option value="">{t('কারণ বাছুন','Choose a reason')}</option>
          <option value="abuse">{t('হয়রানি বা নির্যাতন','Harassment or abuse')}</option>
          <option value="sexual">{t('যৌন বা অনুপযুক্ত কনটেন্ট','Sexual or inappropriate content')}</option>
          <option value="spam">{t('স্প্যাম বা প্রতারণা','Spam or scam')}</option>
          <option value="underage">{t('অপ্রাপ্তবয়স্ক সন্দেহ','Suspected underage user')}</option>
          <option value="threat">{t('হুমকি বা অবৈধ কাজ','Threats or illegal activity')}</option>
          <option value="other">{t('অন্যান্য','Other')}</option>
        </select>
        <textarea aria-label={t('বিবরণ (ঐচ্ছিক)','Additional details (optional)')} name="details" maxLength={500} className="p-3 border rounded-xl w-full" placeholder={t('বিবরণ (ঐচ্ছিক)','Additional details (optional)')}/>
        <p className="my-3 text-sm">{t('রিপোর্টে সাম্প্রতিক বার্তার অংশ যুক্ত হতে পারে। চ্যাট শেষ হবে।','Recent excerpts may be included. Reporting ends the chat.')}</p></> : <p className="my-4">{action==='save'?t('এই ব্রাউজারে ২৪ ঘণ্টার জন্য দৃশ্যমান বার্তা রাখবেন? অন্য ব্যবহারকারীও দেখতে পারেন। প্রতি ২৪ ঘণ্টায় ৫ বার সেভ করা যায়।','Keep visible messages in this browser for 24 hours? Anyone using this browser can read them. Five saves per 24 hours.'):action==='next'?t('এই চ্যাট শেষ করে নতুন কাউকে খুঁজবেন?','End this chat and find someone new?'):action==='block'?t('এই ব্যক্তিকে ব্লক করে চ্যাট শেষ করবেন?','Block this stranger and end the chat?'):t('চ্যাট শেষ করবেন?','End this conversation?')}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="pill" onClick={()=>modal.current?.close()}>{t('বাতিল','Cancel')}</button>
          <button className="pill bg-[#DDD6FE]">{actions[action]}</button>
        </div>
      </form>
    </dialog>
  </>
}

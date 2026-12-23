import {MysteryBox} from './MysteryBox'
import {SavedChats} from './SavedChats'
import {Share} from './Share'
import {Seo,guide} from './Seo'
import {lazy, Suspense} from 'react'
const Chat=lazy(()=>import('./Chat').then(module=>({default:module.Chat})))
import {pages,Policies} from './Policies'
import { BeforeStart } from './BeforeStart'
import { useState, useEffect } from 'react'
import { createRoot,hydrateRoot } from 'react-dom/client'
import { ArrowRight, Globe, Music, Gamepad2, BookOpen, Laptop, MessageSquareMore } from 'lucide-react'
import '@fontsource/hind-siliguri/bengali-400.css'
import '@fontsource/hind-siliguri/bengali-600.css'
import '@fontsource/hind-siliguri/bengali-700.css'
import './style.css'

const topics = [
  [BookOpen,'পড়াশোনা','Studies'], [Laptop,'প্রযুক্তি','Tech'], [Music,'গান','Music'],
  [Gamepad2,'গেমিং','Gaming'], [MessageSquareMore,'ক্যাম্পাস আড্ডা','Chat']
] as const

export function Homepage({initialEnglish=false,alternative=false}:{initialEnglish?:boolean;alternative?:boolean}) {
  const [chat,setChat] = useState(false)
  const [worldwide,setWorldwide] = useState(false)
  const [page,setPage]=useState('')
  const [before, setBefore] = useState(false)
  function changeChat(active:boolean){
    history.replaceState(active?{chat:true}:null,'',active?location.pathname+location.search:'#before-start')
    setChat(active)
  }
  useEffect(()=>{
    const navigate = () => {
      // Forward navigation must not start matchmaking.
      if(history.state?.chat||location.hash==='#chat')history.replaceState(null,'','#before-start')
      setChat(false)
      setPage(location.hash.slice(1))
      if(!pages.includes(location.hash.slice(1)))setBefore(location.hash === "#before-start")
      window.scrollTo(0,0)
    }
    const saved=history.state
    if(saved?.chat && saved.room && !location.hash &&
      (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type==='reload'){
      setWorldwide(saved.worldwide===true)
      setSelected(topics.map(topic=>topic[2]).filter(id=>saved.interests?.includes(id)))
      setBefore(true)
      setChat(true)
    }else{
      try{sessionStorage.removeItem('shec-strangers:refresh')}catch{/* Storage unavailable */}
      if(saved?.chat||location.hash)navigate()
    }
    window.addEventListener('popstate',navigate)
    window.addEventListener("hashchange", navigate)
    return ()=>{
      window.removeEventListener("hashchange", navigate)
      window.removeEventListener('popstate',navigate)
    }
  }, [])
  const [english, setEnglish] = useState(initialEnglish)
  useEffect(()=>{
    const staging=location.hostname.endsWith('.workers.dev')||!document.querySelector('link[rel=canonical]')
    document.querySelector('meta[name=robots]')?.setAttribute('content',staging||before||chat?'noindex,nofollow':'index,follow')
    document.documentElement.lang=english?'en':'bn'
  },[english,before,chat])
  const [selected, setSelected] = useState<string[]>([])
  const t = (bn:string,en:string) => english ? en : bn
  const links=[t('নিরাপত্তা','Safety'),t('গোপনীয়তা','Privacy'),t('শর্তাবলি','Terms')]
  const home=english?'/en/':'/'
  return <div className={chat ? "session" : undefined}>
    <Seo en={english} alternative={alternative}/>
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-2 font-bold tracking-tight">
        <img className="logo" src="/brand-assets/logo-header.webp" width="480" height="132" alt="SHEC Strangers"/>
      </div>
      <Share t={t}/>
      <a className="pill flex items-center gap-2" href={(english?'/':'/en/')+(alternative?guide:'')} hrefLang={english?'bn':'en'} onClick={e=>{
        if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return
        e.preventDefault()
        history.replaceState(history.state,'',e.currentTarget.pathname+location.search+location.hash)
        setEnglish(!english)
      }}><Globe size={19}/>{t('English','বাংলা')}</a>
    </header>
    {pages.includes(page)?<Policies page={page} t={t} back={before?'#before-start':'#'}/>:
    before ? <div hidden={chat}><BeforeStart active={!chat} worldwide={worldwide} setWorldwide={setWorldwide} start={()=>changeChat(true)} t={t} showPolicy={policy=>location.hash=policy}/></div> : <main>
      {alternative?<article className="my-8">
        <h1>{t("বাংলাদেশে অপরিচিতদের সঙ্গে কীভাবে চ্যাট করবেন?","How do I chat with strangers in Bangladesh?")}</h1>
        <p className="mt-4">{t("SHEC Strangers একটি স্বাধীন ছাত্র উদ্যোগ। ১৮ বছর বা তার বেশি বয়সীরা অ্যাকাউন্ট ছাড়াই চ্যাট করতে পারেন। শিক্ষার্থী পরিচয় যাচাই করা হয় না।","SHEC Strangers is an independent student community. Anyone aged 18+ can chat without an account. Student status is unverified.")}</p>
        <a className="start flex items-center justify-center gap-2" href={home+'#before-start'}>{t('চ্যাট শুরু করুন','Start Chat')} <ArrowRight/></a>
        <div className="card space-y-3">
          <h2 className="font-semibold text-xl">{t('“Shamoli Engineering College” খুঁজছেন? এটি কি কলেজের অফিসিয়াল সাইট?','Looking for Shamoli Engineering College? Is this the official site?')}</h2>
          <p>{t('কলেজের ইংরেজি নাম Shyamoli Engineering College (ShEC)। ভর্তি, নোটিশ ও একাডেমিক তথ্যের জন্য দেখুন ','The college uses the spelling Shyamoli Engineering College (ShEC). For admissions, notices and academic information, visit ')}<a className="underline" href="https://shec.ac.bd/">{t('কলেজের অফিসিয়াল ওয়েবসাইট','the official college website')}</a>{t('। SHEC Strangers শিক্ষার্থীদের স্বাধীন চ্যাট কমিউনিটি। কলেজ এটি পরিচালনা করে না।','. SHEC Strangers is an independent student chat community. The college does not run it.')}</p>
          <h2 className="font-semibold text-xl">{t('কার সঙ্গে ম্যাচ হবে?','How does matching work?')}</h2>
          <p>{t('বাংলাদেশের কাউকে খুঁজতে বাংলাদেশ বেছে নিন। অন্য দেশের মানুষের সঙ্গেও কথা বলতে চাইলে বিশ্বব্যাপী বেছে নিন। হোমপেজে গান বা প্রযুক্তির মতো আগ্রহ বাছলে মিল আছে এমন কাউকে আগে খোঁজা হয়। মিল না পেলে একই অঞ্চলের পছন্দের সঙ্গে মানানসই অন্য কারও সঙ্গে ম্যাচ হতে পারে।','Choose Bangladesh for a local match or Worldwide to include other countries. Pick interests on the homepage to give people with shared interests priority. A random match can still happen when your region preferences fit.')}</p>
          <h2 className="font-semibold text-xl">{t('Stranger BD বা Strangers BD-তে অনলাইনে থাকা কারও সঙ্গে কি এখানে ম্যাচ হবে?','Can I match with someone who’s online on Stranger BD or Strangers BD?')}</h2>
          <p>{t('শুধু অন্য সাইটে অনলাইনে থাকলে এখানে ম্যাচ হবে না। SHEC Strangers-এ দুজনকেই আলাদাভাবে চ্যাট শুরু করতে হবে। এখানে নির্দিষ্ট কাউকে খুঁজে নেওয়ার সুযোগ নেই।','SHEC Strangers matches people who start a chat here. Being online on another site won’t put someone in this queue. You can choose interests and a region, but you can’t request a specific person.')}</p>
          <h2 className="font-semibold text-xl">{t('প্রথম বার্তায় কী লিখবেন?','How can two strangers chat without sharing personal details?')}</h2>
          <p>{t('ঠিকানা বা ফোন নম্বর না চেয়েও আলাপ জমতে পারে। জিজ্ঞেস করুন, “বর্ষার দিনে কোন গানটা বারবার শোনেন?” নিজের পছন্দের একটা গানের কথাও বলতে পারেন।','Try asking “Which song would you put on for a rainy evening?” Share your own pick, then ask what they like about theirs. You can skip names, phone numbers and exact locations.')}</p>
          <h2 className="font-semibold text-xl">{t('অস্বস্তি লাগলে কী করবেন?','What if the conversation feels uncomfortable?')}</h2>
          <p>{t('অন্য কারও সঙ্গে কথা বলতে পরবর্তী চাপুন। কেউ হয়রানি করলে চ্যাটের মেনু থেকে রিপোর্ট বা ব্লক করতে পারেন। রিপোর্টের সঙ্গে সাম্প্রতিক কিছু বার্তা পর্যালোচনার জন্য রাখা হয়।','Choose Next to move on. If someone harasses you, use the chat menu to report or block them. A report includes a limited excerpt of recent messages for review.')}</p>
          <a className="inline-block underline" href={home}>{t('হোমপেজে আগ্রহ বেছে নিন','Choose interests on the homepage')}</a>
        </div>
      </article>:<>
      <section className="text-center">
        <h1>{t("একই ক্যাম্পাস,","Same Campus.")} <span>{t("অচেনা মানুষ।","New Connections.")}</span></h1>
        <p>{t("পরিচয় গোপন রেখে নিজের ক্যাম্পাসের নতুন মানুষের সঙ্গে কথা বলুন।","Chat anonymously with new people from your campus.")}</p>
      </section>
      <div className="card">
        <fieldset>
          <legend>{t('আপনার আগ্রহ','Your interests')} <small>{t('(ঐচ্ছিক)','(optional)')}</small></legend>
          <div className="flex flex-wrap gap-2.5">
            {topics.map(([Icon,bn,id])=>{
              const active = selected.includes(id)
              return <button key={id} className="pill" aria-pressed={active}
                onClick={()=>setSelected(active ? selected.filter(x=>x!==id) : [...selected,id])}>
                <Icon size={19}/>{t(bn,id==='Chat'?'Campus chat':id)}
              </button>
            })}
          </div>
        </fieldset>
        <button onClick={()=>location.hash="#before-start"} className="start">{t("চ্যাট শুরু করুন","Start Chatting")} <ArrowRight/></button>
        <p className="text-center">{t('১৮+ · রেজিস্ট্রেশন লাগে না','18+ · No registration required')}　•　{t('র‍্যান্ডম ম্যাচ','Random match')}</p>
      </div>
      <MysteryBox en={english}/>
      <a className="block mt-5 text-center underline text-sm" href={home+guide}>{t("চ্যাট কীভাবে কাজ করে?","How does chat work?")}</a>
      <p className="community">{t("শ্যামলী ইঞ্জিনিয়ারিং কলেজের শিক্ষার্থীদের জন্য স্বাধীন উদ্যোগ। কলেজের অফিসিয়াল প্ল্যাটফর্ম নয়। শিক্ষার্থী পরিচয় যাচাই করা হয় না।","An independent community for Shyamoli Engineering College students. Unofficial and open to adults 18+. Student status is unverified.")}</p>
      </>}
    </main>}
    {chat && <Suspense fallback={<p role="status">{t("লোড হচ্ছে…","Loading…")}</p>}><Chat ids={selected} t={t} worldwide={worldwide} interests={topics.filter(([, ,id])=>selected.includes(id)).map(([,bn,id])=>t(bn,id==='Chat'?'Campus chat':id))} home={()=>{history.replaceState(null,'',location.pathname+location.search);setChat(false);setBefore(false)}} leave={()=>changeChat(false)}/></Suspense>}
    <footer hidden={chat} className="flex flex-wrap justify-center">
      <SavedChats t={t}/>
      {links.map((item,i)=><button key={item} onClick={()=>location.hash=pages[i]}>{item}</button>)}
    </footer>
  </div>
}
if(typeof document!=='undefined'){
  const root=document.getElementById('root')!
  const app=<Homepage initialEnglish={location.pathname.startsWith('/en/')} alternative={location.pathname.endsWith('/'+guide)}/>
  if(root.firstChild) hydrateRoot(root,app)
  else createRoot(root).render(app)
}

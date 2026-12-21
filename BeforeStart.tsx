import {Verification} from './Verification'
import { useState } from 'react'
import { ArrowLeft, Ban, Flag, Globe, LockKeyhole, ShieldCheck, User } from 'lucide-react'

type Props = {
  active:boolean
  worldwide: boolean
  setWorldwide: (value:boolean)=>void
  start: ()=>void
  t: (bn: string, en: string) => string
  showPolicy: (policy: 'terms' | 'privacy') => void
}

export function BeforeStart({ active,t, showPolicy, worldwide, setWorldwide, start }: Props) {

  const [consent, setConsent] = useState(false)
  const rules = [
    [User, t('সবার সঙ্গে সম্মানজনক আচরণ করুন।', 'Treat everyone with respect.')],
    [Ban, t('যৌন, সহিংস বা অবৈধ কনটেন্ট পাঠাবেন না।', 'No sexual, violent or illegal content.')],
    [LockKeyhole, t('নাম, ফোন নম্বর বা ঠিকানা শেয়ার করবেন না।', 'Keep your name, phone number and address private.')],
    [Flag, t('কেউ নিয়ম ভাঙলে রিপোর্ট করুন।', 'Report anyone who breaks the rules.')]
  ] as const

  return <main className="before">
    <section className="text-center">
      <ShieldCheck className="mx-auto mb-3" size={54}/>
      <h1>{t('চ্যাট শুরু করার আগে','Before you start')}</h1>
      <p>{t('নিরাপদ ও সম্মানজনক পরিবেশ বজায় রাখতে এই নিয়মগুলো মেনে চলুন।','Follow these rules to keep conversations safe and respectful.')}</p>
    </section>
    <ul className="card divide-y divide-stone-100">
      {rules.map(([Icon, rule]) => <li key={rule} className="flex items-center gap-3 py-2">
        <Icon size={36}/>{rule}
      </li>)}
    </ul>
    <fieldset>
      <legend>{t('কার সঙ্গে চ্যাট করতে চান?', 'Who would you like to chat with?')}</legend>
      <div className="grid grid-cols-2 gap-2">
        {[false,true].map(global => <label key={String(global)} className="pill flex items-center justify-center gap-2 cursor-pointer">
          <input className="sr-only" type="radio" name="region" checked={worldwide===global} onChange={()=>setWorldwide(global)}/>
          {global ? <Globe size={20}/> : <span className="flag"/>}
          {global ? t('সারা বিশ্ব','Worldwide') : t('শুধু বাংলাদেশ','Bangladesh')}
        </label>)}
      </div>
    </fieldset>
    <div className="flex gap-3 items-start">
      <input id="consent" aria-labelledby="consent-copy" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[#6D28D9]"
        checked={consent} onChange={e=>{setConsent(e.target.checked)}}/>
      <div id="consent-copy">
        <label htmlFor="consent">{t('আমার বয়স ১৮ বছর বা তার বেশি এবং আমি কমিউনিটি নিয়ম,','I am 18 or older and agree to the community rules and')} </label>
        <button onClick={()=>showPolicy('terms')}>{t('শর্তাবলি','Terms')}</button>
        {t(' ও ',' and ')}
        <button onClick={()=>showPolicy('privacy')}>{t('গোপনীয়তা নীতি','Privacy Policy')}</button>
        <label htmlFor="consent">{t('তে সম্মত।','.')}</label>
      </div>
    </div>
    {active&&<Verification t={t} consent={consent} start={start}/>}
    <a href="#" className="flex items-center justify-center gap-2 py-3"><ArrowLeft size={17}/>{t('হোমে ফিরুন','Back to home')}</a>
  </main>
}

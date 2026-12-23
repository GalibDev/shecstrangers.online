import {Gamepad2} from 'lucide-react'
import {rounds,type GameView,type GameAction} from './protocol'
import {questions} from './questions'

export function QuestionGame({game,t,send}:{game:GameView;t:(bn:string,en:string)=>string;send:(action:GameAction,id:string)=>void}){
  const {id,phase,mine,other,score,round}=game
  const q=questions[game.question]
  const options=[t(q.options[0],q.options[2]),t(q.options[1],q.options[3])]
  const revealed=other!==-1
  const done=revealed&&round===rounds
  const number=(value:number)=>value.toLocaleString(t('bn','en'))
  const end=phase==='invited'?t('না','Decline'):phase==='sent'?t('বাতিল','Cancel'):t('খেলা শেষ','End game')
  return <section className="question-game" aria-live="polite">
    <div className="flex items-center justify-between gap-1">
      <strong className="flex items-center gap-1"><Gamepad2 size={18}/>{t('প্রশ্নের খেলা','Question Game')}
        {phase==='playing'&&' · '+number(round)+'/'+number(rounds)}</strong>
      <button className="underline" onClick={()=>send('end',id)}>{end}</button>
    </div>
    {phase==='sent'?<p>{t('আমন্ত্রণ পাঠানো হয়েছে। উত্তরের অপেক্ষায়…','Invitation sent. Waiting for a reply…')}</p>
    :phase==='invited'?<>
      <p>{t('অপরজন ১০টি প্রশ্নের খেলা খেলতে চান। দুজন উত্তর দিলে পছন্দ দেখা যাবে।','Play 10 questions together? Choices appear after you both answer.')}</p>
      <button className="pill bg-[#ede9fe] mx-auto" onClick={()=>send('accept',id)}>{t('খেলব','Accept')}</button>
    </>:<>
      <p>{t(q.bn,q.en)}</p>
      <div className="grid grid-cols-2 gap-2 my-1">
        {options.map((label,i)=><button key={i} className="pill bg-white" disabled={mine!==-1}
          aria-pressed={mine===i} onClick={()=>send(i?'right':'left',id)}>{label}</button>)}
      </div>
      {revealed?<div className="flex flex-wrap justify-center items-center gap-2">
        <span>{mine===other?t('পছন্দ মিলে গেছে!','It’s a match!'):t('অপরজন বেছে নিয়েছেন ','They chose ')+options[other]}</span>
        {done?<strong>{t('মিল ','Match ')}{number(score*100/rounds)}% ({number(score)}/{number(rounds)})</strong>
        :<button className="pill bg-[#ede9fe]" onClick={()=>send('next',id)}>{t('পরের প্রশ্ন','Next question')}</button>}
      </div>:mine!==-1&&<p>{t('অপরজনের উত্তরের অপেক্ষায়…','Waiting for their answer…')}</p>}
    </>}
  </section>
}

import {rewards} from './MysteryBox'
import {useEffect,useState} from 'react'
import {gifts} from './ChatExtras'
import './gift.css'

export function useGiftEffects(active:boolean){
  const [queue,setQueue]=useState<string[]>([])
  const [serial,advance]=useState(0)
  function receive(text:string){
    const gift=[...gifts,...rewards.slice(0,4)].find(([icon])=>text==='🎁 '+icon)
    if(gift)setQueue(items=>items.length<3?[...items,gift[0]]:items)
  }
  const icon=queue[0]
  useEffect(()=>{
    if(!active){setQueue([]);return}
    if(!icon)return
    const timer=setTimeout(()=>{
      setQueue(items=>items.slice(1))
      advance(n=>n+1)
    },2500)
    return ()=>clearTimeout(timer)
  },[active,icon,serial])
  return {receive,effect:active&&icon?<Effect key={serial} icon={icon}/>:null}
}

function Effect({icon}:{icon:string}){
  return <svg aria-hidden="true" className="gift-fx" data-gift={icon} viewBox="0 0 200 200">
    {['🌹✨','👑✨','🐼','🦋'].includes(icon)&&<>
      <circle className="bloom" cx="100" cy="100" r="74" fill="#fff0d9" opacity=".88"/>
      <text x="100" y="134" textAnchor="middle" fontSize="100" className={icon==='🦋'?'butterfly':'bloom'}>{icon.replace('✨','')}</text>
      {[0,45,90,135,180,225,270,315].map(a=><g key={a} transform={'rotate('+a+' 100 100)'}>
        <g transform="translate(100 21)"><path className="spark" style={{animationDelay:a*2+'ms'}} d="M0 -14L4 -4L13 0L4 4L0 14L-4 4L-13 0L-4 -4Z" fill="#ffd659" stroke="#dc8847"/></g>
      </g>)}
    </>}
    <ellipse cx="100" cy="164" rx="47" ry="6" fill="#65302b" opacity=".12"/>
    {icon==='🌹'&&<>
      <path d="M100 160Q85 119 103 88" stroke="#358254" strokeWidth="7" fill="none"/>
      <path d="M96 145Q60 146 54 114Q89 115 96 145M96 128Q100 102 137 104Q126 134 96 128" fill="#49ac72"/>
      <g className="bloom">
        <path d="M57 68Q54 36 92 45Q125 24 141 61L119 95H77Z" fill="#f34766"/>
        <ellipse cx="98" cy="61" rx="23" ry="14" fill="#ad2147"/>
        <path d="M54 55Q120 63 125 105Q55 130 54 55" fill="#ff8792"/>
        <path d="M146 55Q146 128 76 107Q84 72 146 55" fill="#df2750"/>
      </g>
      {[47,132,28,151].map((x,i)=><path key={x} className="fall" style={{animationDelay:600+i*220+'ms'}} transform={'translate('+x+' 69)'} d="M0 0Q19 -4 13 14Q-2 18 0 0" fill="#ff6581"/>)}
    </>}
    {icon==='☕'&&<>
      {[75,98,121].map((x,i)=><path key={x} className="steam" style={{animationDelay:i*230+'ms'}} d={'M'+x+' 85q-14 -12 0 -24t0 -24'} fill="none" stroke="#be8569" strokeLinecap="round" strokeWidth="6"/>)}
      <path d="M141 97C186 85 174 140 136 134" stroke="#e79e78" strokeWidth="11" fill="none"/>
      <ellipse cx="100" cy="153" rx="63" ry="9" fill="#f1a77d"/>
      <path d="M48 91H148Q148 156 98 156T48 91" fill="#ffcea9"/>
      <ellipse cx="98" cy="91" rx="46" ry="11" fill="#693929" stroke="#fff1dd" strokeWidth="5"/>
      <path d="M98 139Q70 118 87 113Q94 111 98 118Q107 105 114 118Q118 125 98 139" fill="#db5347"/>
    </>}
    {icon==='🍫'&&<g transform="rotate(12 100 100)">
      <rect x="60" y="33" width="80" height="123" rx="6" fill="#542416"/>
      {Array.from({length:12},(_,i)=><rect key={i} x={65+i%3*24} y={38+Math.floor(i/3)*28} width="21" height="24" rx="4" fill="#90492c" stroke="#ca8056"/>)}
      <g className="foil">
        <path d="M55 30L70 39L85 30L100 39L115 30L130 39L145 30V101H55Z" fill="#dddbe2"/>
        <rect x="55" y="48" width="90" height="66" rx="4" fill="#d63251"/>
        <path d="M55 48H145L100 76Z" fill="#ffbd89"/>
      </g>
      <path d="M55 110H145V161H55Z" fill="#bd2448"/>
      <path d="M55 122H145" stroke="#ffc683" strokeWidth="6"/>
    </g>}
    {icon==='🧸'&&<>
      <g fill="#c78450">
        <circle cx="64" cy="59" r="17"/><circle cx="132" cy="59" r="17"/>
        <ellipse cx="98" cy="125" rx="36" ry="37"/>
        <ellipse cx="60" cy="124" rx="14" ry="21"/>
        <g className="wave"><rect x="123" y="83" width="27" height="51" rx="14"/><circle cx="136" cy="96" r="8" fill="#ffd3a3"/></g>
      </g>
      <g fill="#efae70"><circle cx="98" cy="80" r="42"/><circle cx="66" cy="151" r="20"/><circle cx="130" cy="151" r="20"/></g>
      <ellipse cx="98" cy="95" rx="22" ry="17" fill="#ffe0b7"/>
      <g fill="#482520"><circle cx="81" cy="76" r="4"/><circle cx="115" cy="76" r="4"/><ellipse cx="98" cy="89" rx="7" ry="5"/></g>
      <path d="M88 99Q98 109 108 99" stroke="#482520" strokeWidth="3" fill="none"/>
      <path className="heart" d="M98 150Q65 125 86 119Q94 118 98 125Q109 110 116 126Q119 135 98 150" fill="#ec365b"/>
    </>}
    {icon==='💐'&&<>
      <path d="M40 78L109 162L157 68Z" fill="#489e72"/>
      <path d="M42 96L113 169L141 101L93 120Z" fill="#ffbf95"/>
      {[0,1,2,3,4].map(i=><g key={i} transform={'translate('+[57,87,130,102,74][i]+' '+[81,56,74,94,100][i]+')'}>
        <g className="bloom" style={{animationDelay:i*110+'ms'}} fill={['#fb7080','#ffc548','#df4775','#ff9fa4','#ab82dd'][i]}>
          {[0,72,144,216,288].map(a=><ellipse key={a} cy="-13" rx="10" ry="13" transform={'rotate('+a+')'}/>)}
          <circle r="8" fill="#fff1ae"/>
        </g>
      </g>)}
      {Array.from({length:10},(_,i)=><g key={i} transform={'rotate('+i*36+' 100 89)'}>
        <ellipse className="scatter" cx="100" cy="56" rx="5" ry="9" fill={i%2?'#ed507e':'#ffb736'}/>
      </g>)}
    </>}
    {icon==='👑'&&<>
      <path d="M32 74L71 99L100 51L129 99L168 74L149 149H51Z" fill="#ffbc22" stroke="#ec8d12" strokeWidth="6" strokeLinejoin="round"/>
      <path d="M51 134H149" stroke="#fff183" strokeWidth="7"/>
      <path d="M100 88L113 106L100 124L87 106Z" fill="#d83563"/>
      {[32,100,168].map(x=><circle key={x} cx={x} cy={x===100?48:71} r="9" fill="#ffda49"/>)}
      {[[32,41],[149,37],[168,126],[57,114],[101,46]].map(([x,y],i)=><g key={x} transform={'translate('+x+' '+y+')'}>
        <path className="spark" style={{animationDelay:i*200+'ms'}} d="M0 -16L4 -4L15 0L4 4L0 16L-4 4L-15 0L-4 -4Z" fill="#fff8b1" stroke="#ffb519"/>
      </g>)}
    </>}
  </svg>
}

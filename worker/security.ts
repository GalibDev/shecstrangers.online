export interface Security {
  DB:D1Database
  LOCAL_TEST?:string
  TURNSTILE_SECRET?:string
  TURNSTILE_SITE_KEY?:string
  SESSIONS_PER_MINUTE:string
  REPORT_DAYS:string
  REPORTS_PER_HOUR:string
  JOINS_PER_MINUTE:string
  CONNECTS_PER_MINUTE:string
}
export async function verify(token:string,secret:string,hostname:string,send:typeof fetch=fetch) {
  if(!token || token.length>2048 || !secret) return false
  const res=await send('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(5000)
  })
  if(!res.ok)return false
  const v=await res.json<{success:boolean;hostname:string;action:string;challenge_ts:string}>()
  const age=Date.now()-Date.parse(v.challenge_ts)
  return v.success===true && age>=-10000 && age<300000 && v.hostname===hostname && v.action==='match'
}
// Admin admission stays closed until the full owner flow has been reviewed.
export async function admin(_req:Request,_env:Security):Promise<string|null> {
  return null
}
export async function body(req:Request,maxBytes=4096) {
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json' || !req.body) return null
  const reader=req.body.getReader()
  const bytes=new Uint8Array(maxBytes)
  let size=0
  for(;;) {
    const {value,done}=await reader.read()
    if(done) break
    if(size+value.length>bytes.length){void reader.cancel();return null}
    bytes.set(value,size)
    size+=value.length
  }
  try {
    const data=JSON.parse(new TextDecoder().decode(bytes.subarray(0,size)))
    return data && typeof data==='object' && !Array.isArray(data)?data:null
  } catch {return null}
}

const digits=new Map<string,string>()
for(const series of ['zero one two three four five six seven eight nine','শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়','shunno ek dui tin char pach choy sat aat noy']){
  series.normalize('NFKC').split(' ').forEach((word,i)=>digits.set(word,String(i)))
}
function phone(text:string){
  const spelled=text.replace(/[\p{L}\p{M}]+/gu,w=>digits.get(w)??w)
  const numeric=spelled.replace(/\+\s+/g,'+').replace(/(?<=\d)[oil|]|[oil|](?=\d)/g,c=>c==='o'?'0':'1')
  const contact=/(?:call|phone|mobile|whatsapp|নম্বর|ফোন)\s*[:=-]?\s*$/u
  for(const match of numeric.matchAll(/\+?\d(?:[^\p{L}\p{M}\d]*\d){6,}/gu)){
    const raw=match[0],n=raw.replace(/\D/g,'')
    if(raw.startsWith('+')||n.startsWith('00')||contact.test(numeric.slice(0,match.index)))return true
    if(/^\d{1,3}(?:,\d{3}){2,}$/.test(raw)||/^(?:19|20)\d\d(?: (?:19|20)\d\d)+$/.test(raw))continue
    if(/^(?:19|20)\d\d[-/.]\d{1,2}[-/.]\d{1,2}$/.test(raw))continue
    if(n.length>=9||/^\d{3}[-. ]\d{4}$/.test(raw))return true
  }
  return false
}
const dictionary=(
  'kutta kuttah kutti kuttiya kuttarbacca kuttarbacha kuttarbachcha kuttarbaccha kuttarbacsa kuttarpola kuttarput kukurerbachcha shuorerbachcha shuyorerbaccha suorerbacca shuorerpola haramjada haramzada khankirmeye khankirmagi magirpola madarchoda bainchud bonchod bhodai bhoda chodna '+
  'gand gaandu gandu gandoo gandmara gandmarwa ganduchoda sawa sawya saowa saoya mang maagi shauwa shawya '+
  'কুত্তা কুত্তারবাচ্চা কুত্তারবাচচা কুত্তারবাচা কুত্তারপোলা কুত্তারপুত কুত্তি কুকুরেরবাচ্চা শুয়োরেরবাচ্চা শুয়োরেরপোলা শুয়রেরবাচ্চা শুয়োরেরপুত শালারবাচ্চা হারামজাদি হারামজাদী খানকিরমেয়ে খানকিমাগি মাগী মাঙ্গ গাণ্ডু গান্ডু গাঁড় গাঁড়ু সাওয়া শাওয়া ভোদাই ভোদা চোদনা বোনচোদ বাইনচুদ '+
  'bhosdike bhosadike bhosdiwale bsdk bhosda behanchod bahinchod benchod bhenchud behnchod madharchod madarchood chutiye chutia chutiyaa chutiyapa randi randika randikabacha kuttekamine kuttekebacche '+
  'कुत्ता कुतिया कुत्तेकाबच्चा गांड गाँड गांडू गांडु चूतिया चुतिया भोसड़ीके भोसडीके बहनचोद भेनचोद मदरचोद मादरचोद हरामजादा रंडी '+
  'arsehole jackass dipshit shithead scumbag douchebag fuckoff fuckyou fuking facking motherfucker mothafucka biatch dickwad pieceofshit ' +
  'fuck fck fuk fucker fucking fucked motherfucker motherfucking shit bullshit bitch bitches ass asshole assholes bastard cunt dickhead dumbass whore slut pussy dick cock sonofabitch '+
  'goanddie killyourselfnow killurself killyourself kys iwillkillyou illkillyou iwillrapeyou illrapeyou rapeyou sendnudes showmeyourtits '+
  'bokachoda bokachuda bokasoda baler choda chodi chodu chudirbhai chutmarani chudmarani chodmarani chudirvai chutiya madarchod madarchot behenchod bhenchod khanki khankirchele khankirpola magi shala sala shalarpola shalarput khankirpolaa madarchud harami bainchod tormakechudi'+
  ' tormarechudi merefelbo tokemerefelbo tokechudbo tokechudi chodbo chudbo chudi '+
  'বোকাচোদা বোকাচুদা চোদা চুদি চুদেরভাই চুদিরভাই চুদমারানি চোদমারানি চুতমারানি চুদবো চুদব চোদি চুতিয়া মাদারচোদ মাদারচুদ মাদারচোত বাইনচোদ বাল শালা শালারপুত শালারপোলা হারামি হারামজাদা মাগি খানকি খাঙ্কি খানকিরছেলে খানকিরপোলা বেশ্যা গুদেরবাচ্চা গুদ তোরমাকেচুদি মাগীরপোলা মাগিরপোলা হারামজাদা চুদা তোকেমেরেফেলব তোকেমেরেফেলবো তোকেধর্ষণকরব তোকেধর্ষণকরবো নগ্নছবিপাঠাও'
).normalize('NFKC').split(' ')
// Fold both sides so doubled consonants survive deliberate elongation.
// Keep "ass" distinct from the ordinary English word "as".
const fold=(word:string)=>word.replace(/([\p{L}\p{M}])\1+/gu,'$1')
const prohibited=new Set(dictionary.filter(word=>word!=='ass').map(fold))
const prefixes=new Set<string>()
for(const term of prohibited){
  for(let i=1;i<term.length;i++)prefixes.add(term.slice(0,i))
}
function abusive(text:string){
  if(/(?:^|[^\p{L}\p{M}])(?:f\*+ck|sh\*+t|b\*+tch)(?![\p{L}\p{M}])/u.test(text))return true
  const decoded=text.replace(/(?<=[a-z])!(?=[a-z])/g,'i').replace(/[01345@$]/g,c=>({'0':'o','1':'i','3':'e','4':'a','5':'s','@':'a','$':'s'})[c]!)
  const tokens=Array.from(decoded.matchAll(/[\p{L}\p{M}\p{N}]+/gu))
  const words=tokens.map(token=>token[0])
  // Keep standalone numbers such as 455 from becoming an insult through leetspeak.
  for(const match of decoded.matchAll(/(?<![\p{L}\p{M}\p{N}])a+[._* -]*s+[._* -]*s+(?![\p{L}\p{M}\p{N}])/gu)){
    if(/[as@$]/.test(text.slice(match.index,match.index+match[0].length)))return true
  }
  const parts=words.map(fold)
  // Join bounded whole tokens for spaced letters, punctuation and multi-word threats.
  for(let i=0;i<words.length;i++){
    let phrase=''
    for(let j=i;j<words.length&&j<i+18;j++){
      const part=parts[j]
      phrase+=phrase.endsWith(part[0])?part.slice(1):part
      if(prohibited.has(phrase)){
        // Short terms split across spaces can be ordinary phrases such as "saw a".
        if(i===j||phrase.length>5||!/\s/.test(decoded.slice(tokens[i].index,tokens[j].index))||
          parts.slice(i,j+1).every(p=>p.length===1))return true
      }
      if(!prefixes.has(phrase))break
    }
  }
  return false
}
export function normalize(text:string){
  return text.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu,'')
    .replace(/[০-৯]/g,d=>String(d.charCodeAt(0)-0x9e6))
}

export function unsafe(text:string,custom?:(text:string)=>boolean) {
  const normalized=normalize(text)
  return /(?:https?:|www\.|t\.me\/|bit\.ly\/|[\w.-]+@[\w.-]+\.[a-z]{2,}|(.)\1{12})/iu.test(normalized)
    ||phone(normalized)||abusive(normalized)||!!custom?.(normalized)
}
export async function purge(db:D1Database,now=Date.now()) {
  await db.batch([
    db.prepare('DELETE FROM strikes WHERE updated<=?').bind(now-30*86400000),
    db.prepare('DELETE FROM reports WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM bans WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM blocks WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM moderation_actions WHERE created<=?').bind(now-90*86400000)
  ])
}

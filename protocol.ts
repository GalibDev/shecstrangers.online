export type VoiceAction='ready'|'invite'|'accept'|'stop'
export type VoiceState='idle'|'sent'|'invited'|'active'|'limited'
export type Clip={type:'clip';room:string;seq:number;effect:number;audio:string}
export type VoiceRequest={type:'voice';room:string;action:VoiceAction}|Clip
export type VoiceResponse={type:'voice';room:string;state:VoiceState}|(Clip & {mine:boolean})

export function validClip(e:Clip){
  return Number.isSafeInteger(e.seq)&&e.seq>0&&Number.isInteger(e.effect)&&e.effect>=0&&e.effect<8
    &&typeof e.audio==='string'&&e.audio.length>=3200&&e.audio.length<=160000
    &&e.audio.length%4===0&&!/[^A-Za-z0-9+/]/.test(e.audio)
}

export type GameAction='invite'|'accept'|'end'|'next'|'left'|'right'
export type GameView={id:string;phase:'sent'|'invited'|'playing';round:number;question:number;mine:number;other:number;score:number}
export const rounds=10
export const questionCount=100
export const reactions=['😂','❤️','😮','😢','😡','👍'] as const
export type Reaction=typeof reactions[number]
const validReaction=(value:unknown)=>value===null||reactions.some(r=>r===value)
export type Choice = { worldwide:boolean; interests:string[] }
export type ClientEvent = VoiceRequest
  | {type:'game';room:string;action:GameAction;id:string}
  | ({type:'join';game?:true} & Choice)
  | {type:'cancel'}
  | {type:'block';room:string}
  | {type:'report';room:string;category:string;details:string}
  | {type:'next'|'disconnect'|'finish'|'again'|'decline'|'typing'|'probe'|'like'|'likeSync'|'gameReady';room:string}
  | {type:'send';room:string;seq:number;text:string;reply?:number}
  | {type:'react';room:string;id:number;emoji:Reaction|null}
  | {type:'seen'|'delivered';room:string;id:number}

export type ServerEvent = VoiceResponse
  | {type:'game';room:string;game:GameView|null}
  | {type:'ready'|'searching'|'cancelled'|'expired'}
  | {type:'online';count:number}
  | {type:'reported'|'blocked';room:string}
  | {type:'error';code:'invalid'|'limit'|'room'|'busy'|'unavailable'|'unsafe'|'moderation'}
  | {type:'match';room:string;seq:number}
  | {type:'offer'|'withdraw'|'invitation';room:string}
  | {type:'liked'|'mutual'|'gameUnavailable'|'gameWait'|'alive'|'typing'|'reconnecting'|'disconnected'|'ended';room:string}
  | {type:'message';room:string;id:number;time:number;text:string;mine:boolean;reply?:number}
  | {type:'reaction';room:string;id:number;mine:boolean;emoji:Reaction|null}
  | {type:'strike';room:string;level:number}
  | {type:'seen'|'delivered';room:string;id:number}

export const categories=['abuse','sexual','spam','underage','threat','other'] as const
const topics = ['Music','Gaming','Studies','Tech','Chat']
export function parseEvent(raw:string,limit:number,voice=false):ClientEvent|null {
  const large=raw.length>Math.min(16384,limit*6+512)
  if(large&&(!voice||raw.length>160256)) return null
  let e
  try { e=JSON.parse(raw) } catch { return null }
  if(!e || typeof e!=='object' || Array.isArray(e)) return null
  if(large&&e.type!=='clip')return null
  const n=Object.keys(e).length
  if(e.type==='cancel') return n===1?e:null
  if(e.type==='join') return (e.game===undefined?n===3:n===4&&e.game===true) && typeof e.worldwide==='boolean' &&
    Array.isArray(e.interests) && e.interests.length<=5 &&
    e.interests.every((i:unknown)=>typeof i==='string' && topics.includes(i)) &&
    new Set(e.interests).size===e.interests.length ? e:null
  if(typeof e.room!=='string'|| !/^[a-f0-9-]{36}$/.test(e.room)) return null
  switch(e.type) {
    case 'game':return n===4&&typeof e.id==='string'&&(e.action==='invite'?e.id==='':
      ['accept','end','next','left','right'].includes(e.action)&&/^[a-f0-9-]{36}$/.test(e.id))?e:null
    case 'voice':return voice&&n===3&&['ready','invite','accept','stop'].includes(e.action)?e:null
    case 'clip':return voice&&n===5&&validClip(e)?e:null
    case 'block':return n===2?e:null
    case 'report':return n===4 && categories.includes(e.category) && typeof e.details==='string' && e.details.length<=500?e:null
    case 'decline': case 'again': case 'finish': case 'next': case 'disconnect': case 'like': case 'likeSync': case 'gameReady': case 'probe': case 'typing': return n===2?e:null
    case 'react':return n===4&&Number.isSafeInteger(e.id)&&e.id>0&&validReaction(e.emoji)?e:null
    case 'send': return (e.reply===undefined?n===4:n===5&&Number.isSafeInteger(e.reply)&&e.reply>0) && Number.isSafeInteger(e.seq) && e.seq>0 &&
      typeof e.text==='string' && e.text.length<=limit && e.text.trim()?e:null
    case 'delivered': case 'seen': return n===3 && Number.isSafeInteger(e.id) && e.id>0?e:null
    default:return null
  }
}

export type Candidate = Choice & {sid:string;bd:boolean;last:string}
export function choose<T extends Candidate>(me:Candidate,waiting:T[]) {
  const pool=waiting.filter(p=>p.sid!==me.sid && (me.worldwide||p.bd) && (p.worldwide||me.bd))
  const fresh=pool.filter(p=>p.sid!==me.last && p.last!==me.sid)
  const eligible=fresh.length?fresh:pool
  const shared=eligible.filter(p=>p.interests.some(i=>me.interests.includes(i)))
  const best=shared.length?shared:eligible
  return best[Math.floor(Math.random()*best.length)] as T|undefined
}

// Reject malformed frames before they can mutate the conversation view.
export function parseServerEvent(raw:string):ServerEvent {
  const e=JSON.parse(raw)
  const positive=(n:number)=>Number.isSafeInteger(n)&&n>0
  if(e && typeof e==='object' && !Array.isArray(e)) {
    const n=Object.keys(e).length
    const hasRoom=typeof e.room==='string' && /^[a-f0-9-]{36}$/.test(e.room)
    switch(e.type) {
      case 'ready': case 'searching': case 'cancelled': case 'expired':
        if(n===1) return e
        break
      case 'voice':
        if(hasRoom&&n===3&&['idle','sent','invited','active','limited'].includes(e.state))return e
        break
      case 'clip':
        if(hasRoom&&n===6&&typeof e.mine==='boolean'&&validClip(e))return e
        break
      case 'online':
        if(n===2 && Number.isSafeInteger(e.count) && e.count>=0) return e
        break
      case 'error':
        if(n===2 && ['invalid','limit','room','busy','unavailable','unsafe','moderation'].includes(e.code)) return e
        break
      case 'match':
        if(n===3 && hasRoom && Number.isSafeInteger(e.seq) && e.seq>=0) return e
        break
      case 'liked': case 'mutual': case 'gameUnavailable': case 'gameWait': case 'invitation': case 'offer': case 'withdraw': case 'reported': case 'blocked': case 'alive': case 'typing': case 'reconnecting': case 'disconnected': case 'ended':
        if(n===2 && hasRoom) return e
        break
      case 'game':{
        const g=e.game
        if(n===3&&hasRoom&&(g===null||(g&&Object.keys(g).length===7&&typeof g.id==='string'&&/^[a-f0-9-]{36}$/.test(g.id)
          &&['sent','invited','playing'].includes(g.phase)&&Number.isInteger(g.round)&&g.round>=0&&g.round<=rounds
          &&Number.isInteger(g.question)&&g.question>=0&&g.question<questionCount&&[-1,0,1].includes(g.mine)
          &&[-1,0,1].includes(g.other)&&Number.isInteger(g.score)&&g.score>=0&&g.score<=g.round)))return e
        break
      }
      case 'reaction':
        if(n===5&&hasRoom&&positive(e.id)&&typeof e.mine==='boolean'&&validReaction(e.emoji))return e
        break
      case 'strike':
        if(n===3&&hasRoom&&positive(e.level)&&e.level<=6)return e
        break
      case 'message':
        if((e.reply===undefined?n===6:n===7&&positive(e.reply)&&e.reply<e.id) && hasRoom && positive(e.id) && positive(e.time) && typeof e.mine==='boolean'
          && typeof e.text==='string' && e.text.length<=16384 && e.text.trim()) return e
        break
      case 'seen': case 'delivered':
        if(n===3 && hasRoom && positive(e.id)) return e
    }
  }
  throw new Error('Invalid chat event')
}

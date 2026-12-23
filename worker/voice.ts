import type {VoiceRequest,VoiceResponse,VoiceState} from '../protocol'

export type VoicePeer={
  voiceReady?:boolean; voiceConsent?:boolean; voiceSeq?:number
  voiceInvite?:number; voiceTimes?:number[];mutedUntil?:number
}

export function resetVoice(s:VoicePeer){
  delete s.voiceReady
  delete s.voiceConsent
  delete s.voiceSeq
}

export function voiceEvent(a:VoicePeer,b:VoicePeer,e:VoiceRequest,now:number,restricted:boolean,
  reply:(event:VoiceResponse,peer:boolean)=>void){
  const status=(state:VoiceState,peer=false)=>reply({type:'voice',room:e.room,state},peer)
  if(e.type==='voice'&&e.action==='ready'){
    a.voiceReady=true
    return
  }
  if(!a.voiceReady)return
  if(!b.voiceReady)return status('limited')
  if(e.type==='voice'&&e.action==='stop'){
    a.voiceConsent=b.voiceConsent=false
    status('idle');status('idle',true)
    return
  }
  if(restricted||(a.mutedUntil??0)>now)return status('limited')
  if(e.type==='voice'){
    if(e.action==='invite'&&!a.voiceConsent&&!b.voiceConsent){
      if((a.voiceInvite??0)>now)return status('limited')
      a.voiceInvite=now+30000
      a.voiceConsent=true
      status('sent');status('invited',true)
    }else if(e.action==='accept'&&b.voiceConsent&&!a.voiceConsent){
      a.voiceConsent=true
      status('active');status('active',true)
    }
    return
  }
  if(!a.voiceConsent||!b.voiceConsent||e.seq<=(a.voiceSeq??0))return status('limited')
  const times=(a.voiceTimes??[]).filter(time=>now-time<60000)
  if(times.length>=3)return status('limited')
  a.voiceTimes=[...times,now]
  a.voiceSeq=e.seq
  reply({...e,mine:false},true)
  reply({...e,mine:true},false)
}

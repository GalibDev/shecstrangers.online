import type {VoiceAction,VoiceState,Clip} from './protocol'
import { rounds,type GameView,type GameAction,parseServerEvent,reactions,type ClientEvent,type ServerEvent,type Reaction,type Choice } from './protocol'

export type Status = 'searching'|'connected'|'reconnecting'|'disconnected'|'ended'|'error'|'expired'
export type Message = { id:number;text:string;mine:boolean;time:number;reply?:number;myReaction?:Reaction;theirReaction?:Reaction;seen?:boolean;delivered?:boolean }
export type VoiceClip=Clip & {mine:boolean}
export type Snapshot = {like?:"liked"|"mutual";voice?:VoiceState;clips?:VoiceClip[];voiceError?:boolean; scores?:{id:string;after:number;score:number}[];game?:GameView;gameUnavailable?:boolean;gameWait?:boolean;status:Status;offer?:string;requested?:boolean;invited?:boolean;strike?:number;strikeEvent?:number;messages:Message[];typing:boolean;count?:number;rejected?:boolean;notice?:'capacity'|'reported'|'blocked'|'unsafe'|'moderation' }
export interface ChatService {
  voice(action:VoiceAction):boolean
  clip(effect:number,audio:string):boolean
  search(options:Choice,resumeRoom?:string):void
  send(text:string,reply?:number):boolean
  like():void
  game(action:GameAction,id?:string):boolean
  react(id:number,emoji:Reaction|null):void
  typing():void
  moderate(action:'report'|'block',category:string,details:string):void
  end():void
  again():void
  decline():void
  close():void
}

const refreshKey='shec-strangers:refresh'
const reconnectWindow=5*60_000
function clearRefresh(){
  try{sessionStorage.removeItem(refreshKey)}catch{/* Storage may be disabled. */}
}
function restore(room:string):Message[]{
  try{
    const data=JSON.parse(sessionStorage.getItem(refreshKey)||'null')
    if(!data||data.room!==room||!Number.isFinite(data.until)||data.until<Date.now()||
      !Array.isArray(data.messages)||data.messages.length>300)return []
    return data.messages.map(({myReaction,theirReaction,seen,delivered,...raw}:Message)=>{
      const m=parseServerEvent(JSON.stringify(raw))
      if(m.type!=='message'||m.room!==room)throw Error('Invalid snapshot')
      return {...m,seen:seen===true,delivered:delivered===true,
        myReaction:myReaction&&reactions.includes(myReaction)?myReaction:undefined,
        theirReaction:theirReaction&&reactions.includes(theirReaction)?theirReaction:undefined}
    })
  }catch{return []}
  finally{clearRefresh()}
}

export function chatService(update:(state:Snapshot)=>void,notify:(invitation?:boolean)=>void,onGift?:(text:string)=>void,onMilestone?:(count:number)=>void):ChatService{
  let voiceSeq=0
  let state:Snapshot={status:'searching',messages:[],typing:false}
  let socket:WebSocket|undefined, choice:Choice
  let stopped=false,room='',seq=0,attempt=0,generation=0,lastTyping=0,read=0
  let deadline=0,hiddenAt=0,waiting=false,probe:number
  let retry:number,typingTimer:number,seenTimer:number
  let offerTimer:number
  // Keep the transcript in memory until navigation. Only the same confirmed room can restore it.
  let restoring=false
  function returned(e:PageTransitionEvent){if(e.persisted)clearRefresh()}
  function checkpoint(){
    if(!room||!state.messages.length)return
    try{
      sessionStorage.setItem(refreshKey,JSON.stringify({room,until:Date.now()+reconnectWindow,messages:state.messages}))
    }catch{clearRefresh()}
  }
  function publish(change:Partial<Snapshot>) {
    if(change.status&&state.offer){
      clearTimeout(offerTimer)
      state={...state,offer:undefined,requested:false}
    }
    if(change.status==='searching'||change.status==='ended')change.scores=undefined
    if(change.status&&change.status!=='connected'){
      change.voice=undefined
      change.clips=undefined
      change.voiceError=false
    }
    state={...state,...change}
    if(!state.offer)state.invited=false
    if(history.state?.chat && history.state.room!==room){
      clearRefresh()
      history.replaceState({chat:true,room,started:room?Date.now():undefined,...choice},'')
    }
    update(state)
  }
  function post(e:ClientEvent) {
    if(socket?.readyState!==WebSocket.OPEN || socket.bufferedAmount>65536) return false
    socket.send(JSON.stringify(e))
    return true
  }
  let receiptScheduled=false,delivered=0
  function markSeen() {
    if(!read||!room||state.status!=='connected'||receiptScheduled)return
    receiptScheduled=true
    seenTimer=window.setTimeout(()=>{
      receiptScheduled=false
      if(!read||!room||state.status!=='connected')return
      // A visible-tab Seen is cumulative and also acknowledges delivery.
      if(document.hidden){
        if(read>delivered&&post({type:'delivered',room,id:read}))delivered=read
      }else if(post({type:'seen',room,id:read}))read=0
    },450)
  }
  function foreground(){
    if(stopped)return
    if(document.hidden){
      hiddenAt=Date.now()
      clearTimeout(probe)
      return
    }
    const away=hiddenAt?Date.now()-hiddenAt:0
    hiddenAt=0
    markSeen()
    if(waiting){
      clearTimeout(retry)
      void connect()
    }else if(away>=3000&&room&&socket?.readyState===WebSocket.OPEN){
      // One liveness check after suspension, never a repeating heartbeat.
      const ws=socket
      clearTimeout(probe)
      post({type:'probe',room})
      probe=window.setTimeout(()=>{
        if(ws===socket&&!document.hidden&&room&&ws.readyState===WebSocket.OPEN){
          ws.close(4100)
          generation++
          reconnect()
        }
      },3500)
    }
  }
  function stop() {
    clearTimeout(offerTimer)
    stopped=true
    generation++
    clearTimeout(retry)
    clearTimeout(typingTimer)
    receiptScheduled=false
    clearTimeout(seenTimer)
    clearTimeout(probe)
    waiting=false
    deadline=hiddenAt=0
    document.removeEventListener('visibilitychange',foreground)
    window.removeEventListener('pageshow',foreground)
    window.removeEventListener('pagehide',checkpoint)
    window.removeEventListener('pageshow',returned)
    window.removeEventListener('online',foreground)
    socket?.close(1000)
    socket=undefined
  }
  function fail(status:'ended'|'error'|'expired'|'disconnected') {
    stop()
    room=''
    publish({status,typing:false})
  }
  function receive(e:ServerEvent) {
    clearTimeout(probe)
    if(e.type==='alive')return
    if(e.type==='offer'){
      if(!['ended','disconnected','searching'].includes(state.status))return
      clearTimeout(offerTimer)
      offerTimer=window.setTimeout(()=>publish({offer:undefined}),60000)
      return publish({offer:e.room,requested:false,invited:false})
    }
    if(e.type==='invitation'){
      if(state.offer!==e.room||state.requested||state.invited)return
      publish({invited:true})
      if(document.hidden||!document.hasFocus())notify(true)
      return
    }
    if(e.type==='withdraw'){
      if(state.offer===e.room)publish({offer:undefined})
      return
    }
    if(e.type==='expired') return fail('expired')
    if(e.type==='online') return publish({count:e.count})
    if(e.type==='ready') {
      if(room) return fail('disconnected')
      post({type:'join',...choice,game:true})
      return
    }
    if(e.type==='error') {
      // A receipt or reaction can cross a room change. Never tear down the
      // current conversation for an event rejected from the previous room.
      if(e.code==='room')return
      if(e.code==='busy'){publish({notice:'capacity'});return fail('error')}
      if(e.code==='unsafe'||e.code==='moderation')return publish({notice:e.code})
      if(e.code==='unavailable'||e.code==='limit'||e.code==='invalid') return publish({rejected:true})
      return fail('error')
    }
    if(e.type==='searching') {
      deadline=attempt=0
      room=''
      return publish({status:'searching',messages:[],typing:false})
    }
    if(e.type==='match') {
      if(room&&room!==e.room)return fail('disconnected')
      if(restoring||room===e.room)post({type:'likeSync',room:e.room})
      if(['localhost','127.0.0.1','staging.shecstrangers.online'].includes(location.hostname)){
        post({type:'voice',room:e.room,action:'ready'})
        publish({voice:'idle',clips:[],voiceError:false})
      }
      if(restoring)post({type:'gameReady',room:e.room})
      deadline=attempt=0
      if(room!==e.room) { read=delivered=lastTyping=0; publish({messages:[],scores:undefined,like:undefined}) }
      room=e.room
      window.addEventListener('pagehide',checkpoint)
      seq=e.seq
      const messages=restoring?restore(room):state.messages
      restoring=false
      publish({status:'connected',game:undefined,gameUnavailable:false,gameWait:false,typing:false,rejected:false,messages})
      markSeen()
      return
    }
    if(!room && e.type==='disconnected' && state.status==='searching'){
      post({type:'join',...choice,game:true})
      return
    }
    if(!('room' in e) || e.room!==room) return
    switch(e.type) {
      case 'reconnecting': publish({status:'reconnecting',typing:false});break
      case 'disconnected': case 'ended':
        room=''
        publish({status:e.type,typing:false,messages:e.type==='ended'?[]:state.messages})
        break
      case 'reported':case 'blocked':
        room=''
        publish({status:'ended',messages:[],typing:false,notice:e.type})
        break
      case 'typing':
        publish({typing:true})
        clearTimeout(typingTimer)
        typingTimer=window.setTimeout(()=>publish({typing:false}),3800)
        break
      case 'gameUnavailable':publish({gameUnavailable:true});break
      case 'voice':
        if(e.state==='limited')publish({voiceError:true})
        else publish({voice:e.state,voiceError:false,clips:e.state==='idle'?[]:state.clips})
        break
      case 'clip':
        if(state.voice==='active')publish({clips:[...(state.clips??[]).slice(-5),e],voiceError:false})
        break
      case 'gameWait':publish({gameWait:true});break
      case 'game':{
        const game=e.game??undefined
        let scores=state.scores
        const finished=game?.round===rounds&&game.other!==-1
        if(finished&&!scores?.some(item=>item.id===game.id)){
          const after=state.messages.at(-1)?.id??0
          scores=[...(scores??[]).slice(-19),{id:game.id,after,score:game.score}]
        }
        publish({gameUnavailable:false,gameWait:false,game:finished?undefined:game,scores})
        break
      }
      case 'reaction':
        publish({messages:state.messages.map(m=>m.id===e.id?{...m,[e.mine?'myReaction':'theirReaction']:e.emoji??undefined}:m)})
        break
      case 'strike':
        publish({strike:e.level,strikeEvent:(state.strikeEvent??0)+1,notice:'unsafe',rejected:false})
        if(e.level>=3&&e.level<=5)fail('ended')
        break
      case 'liked': case 'mutual': publish({like:e.type});break
      case 'message':
        if(state.messages.some(m=>m.id===e.id)) break
        if([50,100,200,500].includes(e.id))onMilestone?.(e.id)
        publish({messages:[...state.messages.slice(-299),e],typing:e.mine?state.typing:false,rejected:false})
        if(e.text.startsWith('🎁 '))onGift?.(e.text)
        if(!e.mine) {
          if(document.hidden||!document.hasFocus())notify()
          read=e.id
          markSeen()
        }
        break
      case 'delivered': case 'seen':
        publish({messages:state.messages.map(m=>m.mine && m.id<=e.id?{...m,delivered:true,[e.type]:true}:m)})
    }
  }
  function reconnect() {
    if(stopped) return
    if(room&&!deadline)deadline=Date.now()+reconnectWindow
    if(room?Date.now()>=deadline:attempt>=6)return fail('error')
    publish({status:'reconnecting',typing:false})
    const delay=Math.min(attempt>=8?15000:5000,400*2**attempt++)*(0.75+Math.random()*0.5)
    waiting=true
    if(!room||!document.hidden)retry=window.setTimeout(connect,delay)
  }
  async function connect() {
    if(stopped||room&&waiting&&document.hidden)return
    waiting=false
    const ticket=++generation
    try {
      if(attempt>0) {
        const res=await fetch('/api/resume',{method:'POST',signal:AbortSignal.timeout(6000)})
        if(ticket!==generation) return
        if([502,503,504].includes(res.status)&&(room||attempt<6))return reconnect()
        if(res.status===429||res.status===503)publish({notice:'capacity'})
        if(!res.ok) return fail(res.status===401?'expired':'error')
      }
      const ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/api/ws')
      socket=ws
      retry=window.setTimeout(()=>{if(ticket===generation && ws.readyState===WebSocket.CONNECTING) ws.close()},8000)
      ws.onopen=()=>{if(ticket===generation)clearTimeout(retry)}
      ws.onmessage=event=>{
        if(ticket!==generation)return
        try { receive(parseServerEvent(event.data)) } catch { fail('error') }
      }
      ws.onclose=event=>{
        if(ticket!==generation)return
        clearTimeout(retry)
        clearTimeout(probe)
        if(!room&&(state.status==='disconnected'||state.status==='ended')){
          publish({offer:undefined})
          return stop()
        }
        if(event.code===4001) fail('expired')
        else if(event.code===4008) fail('error')
        else reconnect()
      }
    } catch { if(ticket===generation) reconnect() }
  }
  return {
    search(options,resumeRoom) {
      choice=options
      restoring=!!resumeRoom
      if(resumeRoom)room=resumeRoom
      publish({strike:undefined,notice:undefined,count:undefined,rejected:false})
      if(!resumeRoom && room && post({type:'next',room})) {
        room=''
        read=0
        publish({messages:[],status:'searching',typing:false})
        return
      }
      publish({messages:[],status:resumeRoom?'reconnecting':'searching',typing:false})
      if(!room && post({type:'join',...choice,game:true})) return
      stop()
      stopped=false
      room=resumeRoom||''
      attempt=resumeRoom?1:0
      document.addEventListener('visibilitychange',foreground)
      window.addEventListener('pageshow',foreground)
      window.addEventListener('pagehide',checkpoint)
      window.addEventListener('pageshow',returned)
      window.addEventListener('online',foreground)
      void connect()
    },
    typing() {
      if(room && Date.now()-lastTyping>3000) {
        lastTyping=Date.now()
        post({type:'typing',room})
      }
    },
    like(){if(room&&state.status==='connected'&&!state.like)post({type:'like',room})},
    voice(action){return !!room&&state.status==='connected'&&post({type:'voice',room,action})},
    clip(effect,audio){return !!room&&state.voice==='active'&&post({type:'clip',room,seq:++voiceSeq,effect,audio})},
    game(action,id=''){
      if(!room||state.status!=='connected'||!post({type:'game',room,action,id}))return false
      if(action==='invite')publish({gameUnavailable:false,gameWait:false})
      return true
    },
    react(id,emoji){if(room)post({type:'react',room,id,emoji})},
    send(text,reply) { publish({notice:undefined});return !!room && post({type:'send',room,text,reply,seq:++seq}) },
    moderate(action,category,details){
      if(!room||!post(action==='block'?{type:'block',room}:{type:'report',room,category,details}))
        publish({notice:'moderation'})
    },
    again(){
      if(state.offer&&!state.requested&&post({type:'again',room:state.offer}))publish({requested:true,invited:false})
    },
    decline(){
      if(state.offer&&state.invited&&post({type:'decline',room:state.offer}))publish({offer:undefined})
    },
    end() {
      window.removeEventListener('pagehide',checkpoint)
      clearRefresh()
      if(!room || !post({type:'finish',room})) {
        stop()
        room=''
        publish({status:'ended',typing:false,messages:[]})
      }
    },
    close() {
      clearRefresh()
      if(room) post({type:'disconnect',room})
      else post({type:'cancel'})
      stop()
    }
  }
}

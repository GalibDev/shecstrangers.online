import {questionCount,rounds,type GameAction,type GameView} from '../protocol'

export type Player={game?:{deck:number[];view:GameView};inviteAfter?:number}

export function play(a:Player,b:Player,action:GameAction,id:string,now:number){
  if(action==='invite'){
    const finished=a.game?.view.round===rounds&&a.game.view.other!==-1
    if(!finished&&(a.game||b.game||(a.inviteAfter??0)>now))return false
    a.inviteAfter=now+30000
    const view:GameView={id:crypto.randomUUID(),phase:'sent',round:0,question:0,mine:-1,other:-1,score:0}
    a.game={deck:[],view}
    b.game={deck:[],view:{...view,phase:'invited'}}
    return true
  }
  const x=a.game?.view,y=b.game?.view
  if(!x||!y||x.id!==id||y.id!==id)return false
  if(action==='end'){
    delete a.game
    delete b.game
    return true
  }
  if(action==='accept'){
    if(x.phase!=='invited'||y.phase!=='sent')return false
    const pool=Array.from({length:questionCount},(_,i)=>i)
    const deck=Array.from({length:rounds},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0])
    a.game={deck,view:x}
    b.game={deck,view:y}
  }else if(action==='next'){
    if(x.other<0||x.round>=rounds)return false
  }else{
    if(x.phase!=='playing'||x.mine!==-1)return false
    x.mine=action==='left'?0:1
    if(y.mine!==-1){
      x.other=y.mine
      y.other=x.mine
      if(x.mine===y.mine){x.score++;y.score++}
    }
    return true
  }
  const token=crypto.randomUUID()
  for(const view of [x,y]){
    view.id=token
    view.phase='playing'
    view.question=a.game!.deck[view.round++]
    view.mine=view.other=-1
  }
  return true
}

// Only internal shard calls reach this handler. No reusable Google credentials are stored.
type Flow={id:string;binding:string;gate:string;expires:number;nonce:string;verifier:string;state:string}
type Ticket={id:string;binding:string;gate:string;expires:number;sub:string;csrf:string}
export const adminTTL=(remember:boolean)=>remember?30*86400:900
export const accounts=['owner','admin1','admin2','admin3','admin4'] as const
export function ownerState(kv:DurableObjectStorage['kv'],data:Record<string,string>,limit:(key:string,n:number)=>boolean){
  const deny=(status=403)=>new Response(null,{status})
  const now=Date.now()
  const {action,id,gate,binding}=data
  if(action==='begin'||action==='consume'){
    const flows=(kv.get<Flow[]>('oauth-flows')||[]).filter(f=>f.expires>now && f.binding===binding)
    if(action==='begin'){
      if(!limit('owner-start',15))return deny(429)
      const {nonce,verifier,state}=data
      kv.put('oauth-flows',[...flows.slice(-14),{id,binding,gate,nonce,verifier,state,expires:now+300000}])
      return deny(204)
    }
    const f=flows.find(item=>item.id===id && item.state===data.state)
    if(!f)return deny()
    kv.put('oauth-flows',flows.filter(item=>item!==f))
    return Response.json(f)
  }
  const enabled=(key:string)=>!kv.get(key+'-disabled')
  const valid=(key:string,sub:string)=>enabled(key)&&accounts.every(k=>{
    const pinned=kv.get<string>(k+'-sub')
    return !pinned||(k===key?pinned===sub:pinned!==sub)
  })
  if(action==='pending'){
    const key=accounts.find(k=>k===data.account)
    if(!key||!data.sub||!valid(key,data.sub))return deny()
    kv.put(key+'-pending',{id,binding,gate,sub:data.sub,csrf:data.csrf,expires:now+180000})
    return deny(204)
  }
  const pending=action==='challenge'||action==='complete'
  for(const key of accounts){
    const ticket=kv.get<Ticket>(key+(pending?'-pending':'-session'))
    if(!ticket||ticket.id!==id||ticket.gate!==gate||ticket.binding!==binding||
       ticket.expires<=now||!valid(key,ticket.sub))continue
    if(!pending&&kv.get(key+'-sub')!==ticket.sub)return deny()
    if(action==='challenge'||action==='read')return Response.json({csrf:ticket.csrf,account:key})
    if(data.csrf!==ticket.csrf)return deny()
    if(action==='complete'){
      if(!limit(key+'-totp',5))return deny(429)
      const counter=Number(data.counter)
      if(data.account!==key||!Number.isSafeInteger(counter)||counter<Math.floor((now-5000)/30000)||
        counter>Math.floor(now/30000)||counter<=Number(kv.get(key+'-counter')||0))return deny()
      kv.put(key+'-sub',ticket.sub)
      kv.put(key+'-counter',counter)
      kv.delete(key+'-pending')
      const device=data.device
      kv.put(key+'-session',{id:data.session,binding,gate:device||gate,sub:ticket.sub,csrf:crypto.randomUUID(),expires:now+adminTTL(!!device)*1000})
      return deny(204)
    }
    if(action==='logout'){kv.delete(key+'-session');return deny(204)}
    if(action==='access'){
      const target=accounts.find(k=>k!=='owner'&&k===data.target)
      if(key!=='owner'||!target||!['true','false'].includes(data.enabled))return deny()
      kv.put(target+'-disabled',data.enabled==='false')
      kv.delete(target+'-session')
      kv.delete(target+'-pending')
      return deny(204)
    }
    if(action==='list'&&key==='owner')return Response.json(accounts.slice(1).map(account=>({account,enabled:enabled(account)})))
    if(action==='write')return Response.json({account:key})
    return deny()
  }
  return deny()
}

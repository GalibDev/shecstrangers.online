// Local-only capacity probe. No target URL, deployment, credentials or remote bindings.
import {unstable_dev} from 'wrangler'
import WebSocket from 'ws'
import {freemem} from 'node:os'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {once} from 'node:events'

const capacity=process.argv.includes('--capacity')
const sizes=process.argv.slice(2).filter(x=>x!=='--capacity').map(Number)
if(capacity&&!sizes.length)sizes.push(1000)
if(!sizes.length)sizes.push(100,500,1000,1500)
if(sizes.some(n=>!Number.isInteger(n)||n<2||n>2000||n%2))throw Error('Use even session counts from 2 to 2000')
const round=x=>Math.round(x*100)/100
async function pool(items,work,width=capacity?8:24) {
  const queue=items.slice()
  await Promise.all(Array.from({length:width},async()=>{
    while(queue.length)await work(queue.shift())
  }))
}
async function waitUntil(done,ms=12000){
  const end=performance.now()+ms
  while(!done() && performance.now()<end)await sleep(20)
}
function resources(){
  if(process.platform!=='win32')return null
  try {
    const script=`$all=Get-CimInstance Win32_Process; $ids=@(${process.pid}); for($i=0;$i -lt 4;$i++){$ids+=@($all | Where-Object {$_.ParentProcessId -in $ids} | Select-Object -ExpandProperty ProcessId)}; $ps=Get-Process workerd -ErrorAction SilentlyContinue | Where-Object {$_.Id -in $ids}; if($ps){@{processes=@($ps).Count;cpuSec=[math]::Round(($ps|Measure-Object CPU -Sum).Sum,2);rssMiB=[math]::Round(($ps|Measure-Object WorkingSet64 -Sum).Sum/1MB)}|ConvertTo-Json -Compress}`
    return JSON.parse(execFileSync('powershell.exe',['-NoProfile','-Command',script],{encoding:'utf8',windowsHide:true}))
  }catch{return null}
}
async function run(n){
  const records=capacity?5000:n*5
  const dev=await unstable_dev('tests/runtime.ts',{config:'wrangler.jsonc',ip:'127.0.0.1',port:0,inspectorPort:0,
    local:true,persist:false,logLevel:'error',vars:{LOCAL:'1',LOCAL_TEST:'1',MAX_CONNECTIONS:String(n),MAX_SESSIONS:String(records),SESSIONS_PER_MINUTE:String((capacity?records:n)+10)},
    experimental:{forceLocal:true,disableExperimentalWarning:true,disableDevRegistry:true,watch:false}})
  const origin='http://127.0.0.1:'+dev.port
  const clients=Array.from({length:n},(_,i)=>({i})),sockets=[],latencies=[],pending=new Map()
  const failures={}
  function error(code){ failures[code]=(failures[code]||0)+1 }
  let http=0,upgrades=0,frames=0,errors=0,sent=0
  const begin=performance.now(),cpu=process.cpuUsage()
  async function post(path,cookie='',data){
    http++
    const response=await fetch(origin+'/api/'+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(data)})
    if(!response.ok)throw Error(String(response.status))
    return response
  }
  function send(c,event){
    if(c.socket.readyState!==1){errors++;return}
    frames++
    c.socket.send(JSON.stringify(event))
  }
  async function issue(){
    const token=(await (await post('verification')).json()).test
    return (await post('session','',{token,consent:true})).headers.get('set-cookie').split(';')[0]
  }
  async function connect(c,resume=false){
    try {
      if(!resume)c.cookie=await issue()
      else await post('resume',c.cookie)
      upgrades++
      const ws=new WebSocket(origin+'/api/ws',{headers:{origin,cookie:c.cookie},handshakeTimeout:12000})
      sockets.push(ws)
      c.socket=ws
      c.intentional=false
      ws.on('error',()=>{})
      ws.on('close',code=>{if(c.socket===ws && !c.intentional)error('close-'+code)})
      ws.on('message',raw=>{
        const e=JSON.parse(raw)
        if(e.type==='ready')send(c,{type:'join',worldwide:true,interests:['Tech']})
        if(e.type==='match'){
          if(resume && c.room===e.room)c.recovered=true
          c.room=e.room
        }
        if(e.type==='error'||e.type==='expired'){errors++;error(e.code||e.type)}
        if(e.type==='message'&&!e.mine){
          const item=pending.get(e.text)
          if(!item || item.room!==c.room || item.sender===c.i){errors++;return}
          latencies.push(performance.now()-item.start)
          pending.delete(e.text)
          if(!capacity)send(c,{type:'delivered',id:e.id,room:e.room})
          send(c,{type:'seen',id:e.id,room:e.room})
        }
      })
      await once(ws,'open')
    }catch(err){errors++;error(err.code||err.name+' '+err.message.slice(0,50))}
  }
  try {
    let reserve,sessionOverflow,socketOverflow
    if(capacity)await pool(Array.from({length:records-n}),async()=>{reserve=await issue()})
    await pool(clients,c=>connect(c))
    await waitUntil(()=>clients.every(c=>c.room))
    const connected=clients.filter(c=>c.socket?.readyState===1)
    const matched=connected.filter(c=>c.room)
    const rooms=Map.groupBy(matched,c=>c.room)
    const pairs=[...rooms.values()].filter(pair=>pair.length===2)
    const rampSec=round((performance.now()-begin)/1000)
    if(capacity){
      try{await issue()}catch(e){sessionOverflow=e.message}
      const extra=new WebSocket(origin+'/api/ws',{headers:{origin,cookie:reserve},handshakeTimeout:12000})
      sockets.push(extra)
      socketOverflow=await new Promise(resolve=>{
        extra.on('unexpected-response',(_,r)=>{r.resume();resolve(r.statusCode)})
        extra.on('open',()=>resolve(101))
        extra.on('error',()=>resolve(0))
      })
      if(sessionOverflow!=='429'||socketOverflow!==503)error('overflow')
    }
    const rounds=capacity?3:1
    const startTraffic=performance.now()
    for(let seq=1;seq<=rounds;seq++){
      for(const c of matched){
        if(capacity){
          const due=startTraffic+((seq-1)*n+c.i)*10000/n
          const delay=due-performance.now()
          if(delay>0)await sleep(delay)
          send(c,{type:'typing',room:c.room})
        }
        const text='probe-'+seq+'-'+c.i
        pending.set(text,{start:performance.now(),room:c.room,sender:c.i})
        send(c,{type:'send',room:c.room,seq,text})
        sent++
      }
    }
    await waitUntil(()=>!pending.size)
    const trafficSec=round((performance.now()-startTraffic)/1000)
    await sleep(500)
    const sample=pairs.slice(0,Math.ceil(n/(capacity?5:100))).map(pair=>pair[0])
    sample.forEach(c=>{c.intentional=true;c.socket.terminate()})
    await sleep(500)
    await pool(sample,c=>connect(c,true),24)
    await waitUntil(()=>sample.every(c=>c.recovered))
    const resumed=sample.filter(c=>c.recovered).length
    latencies.sort((a,b)=>a-b)
    const pct=p=>latencies.length?round(latencies[Math.ceil(p*latencies.length)-1]):null
    const usage=process.cpuUsage(cpu)
    const result={n,records:capacity?records:n,rounds,trafficSec,sessionOverflow,socketOverflow,failures,connected:connected.length,pairs:pairs.length,sent,received:latencies.length,
      failedDeliveryPct:sent?round(100*pending.size/sent):null,errors,resumed,attempts:sample.length,
      p50:pct(.5),p95:pct(.95),p99:pct(.99),http,upgrades,frames,rampSec,elapsedSec:round((performance.now()-begin)/1000),
      nodeCpuSec:round((usage.user+usage.system)/1e6),nodeRssMiB:Math.round(process.memoryUsage().rss/1048576),workerd:resources()}
    console.log(JSON.stringify(result))
    return !errors && !Object.keys(failures).length && resumed===sample.length && pairs.length===n/2 && latencies.length===n*rounds
  } finally {
    for(const ws of sockets)ws.terminate()
    await sleep(600)
    await dev.stop()
  }
}
for(const n of sizes){
  if(freemem()<1200*1024**2 || !await run(n)){process.exitCode=1;break}
}

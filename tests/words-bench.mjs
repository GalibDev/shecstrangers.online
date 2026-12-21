// Local V8 only. No Cloudflare requests, credentials, or chat data.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,context,next){
  return next(id==='./security'&&context.parentURL.endsWith('/worker/words.ts')?'./security.ts':id,context)
}})
const {BlockedWords}=await import('../worker/words.ts')
const entries=Array.from({length:10000},(_,i)=>({term:'a a a a a a a '+'ক'.repeat(62)+String(i).padStart(4,'0'),enabled:true}))
const pages=Array.from({length:20},(_,i)=>{
  const part=entries.slice(i*500,i*500+500)
  return {value:JSON.stringify(i?part:{version:1,total:10000,entries:part})}
})
const load=()=>{
  const dict=new BlockedWords()
  dict.load(pages[0].value,pages.slice(1))
  return dict
}
function measure(name,op,size){
  const cpu=[],wall=[]
  for(let i=0;i<10;i++)op()
  for(let i=0;i<10;i++){
    const before=process.threadCpuUsage()
    for(let j=0;j<size;j++){
      const start=performance.now()
      op()
      wall.push(performance.now()-start)
    }
    const {user,system}=process.threadCpuUsage(before)
    cpu.push((user+system)/1000/size)
  }
  wall.sort((a,b)=>a-b)
  console.log(name,'max batch CPU/op, p99 and max wall (ms)',...[Math.max(...cpu),wall[Math.floor(wall.length*.99)],wall.at(-1)].map(n=>n.toFixed(3)))
}
const dict=load()
assert(dict.blocked(entries.at(-1).term))
measure('cold index + JSON',load,5)
measure('search',()=>dict.page(1,'ককককককককককককককককককখ'),50)
for(const input of ['a '.repeat(500),'ক '.repeat(500),'hello '.repeat(166)]){
  assert(!dict.blocked(input))
  measure('full moderation '+input.length,()=>dict.blocked(input),100)
}
async function measureAdmin(name,setup){
  const samples=[]
  for(let i=0;i<6;i++){
    const op=setup()
    const before=process.threadCpuUsage()
    for(let j=0;j<20;j++)await op(j)
    const {user,system}=process.threadCpuUsage(before)
    samples.push((user+system)/20000)
  }
  console.log(name,'max batch CPU/op (ms)',Math.max(...samples).toFixed(3))
}
// Capture admin JS work, including payload encoding. Database I/O is measured separately in integration tests.
const db={prepare:()=>({bind:()=>null}),batch:async()=>{}}
await measureAdmin('TXT export',()=>async()=>{
  const r=await dict.admin(new Request('https://local/?export=1'),db,1000)
  assert.equal(r.status,200)
  await r.arrayBuffer()
})
await measureAdmin('500-entry write',()=>{
  const cache=new BlockedWords()
  return async version=>{
    const text=entries.slice(version*500,(version+1)*500).map(e=>e.term).join('\n')
    const req=new Request('https://local/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,action:'add',text})})
    assert.equal((await cache.admin(req,db,1000)).status,200)
  }
})

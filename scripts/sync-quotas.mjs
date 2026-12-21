// Local operator command. Never send Wrangler credentials to the deployed Worker.
import {execFileSync} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'
const production=process.argv.includes('--production')
const canary=process.argv.includes('--canary')
async function sync(remaining){
  const root=JSON.parse(await readFile('wrangler.jsonc','utf8'))
  const cfg=production?root:root.env.staging
  const db=cfg.d1_databases.find(x=>x.binding==='DB')
  if(db.database_name!==(production?'shec-strangers':'shec-strangers-staging')||cfg.name!==db.database_name)throw Error()
  const {token}=JSON.parse(execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','auth','token','--json'],{stdio:['ignore','pipe','pipe']}))
  async function api(path,body){
    const res=await fetch('https://api.cloudflare.com/client/v4/'+path,{
      signal:AbortSignal.timeout(20000),redirect:'error',method:body?'POST':'GET',body:JSON.stringify(body),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}})
    const json=await res.json()
    if(!res.ok||json.errors?.length||json.success===false)throw Error()
    return json.result??json.data
  }
  const accounts=await api('accounts')
  if(accounts.length!==1)throw Error()
  const id=accounts[0].id
  const asOf=new Date().toISOString().slice(0,19)+'Z'
  const path='accounts/'+id+'/d1/database/'+db.database_id
  if((await api(path)).name!==db.database_name)throw Error()
  const data=await api('graphql',{query:`query($id:String!,$from:Time!,$to:Time!){viewer{accounts(filter:{accountTag:$id}){
    workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$from,datetime_leq:$to}){sum{requests}}
    durableObjectsInvocationsAdaptiveGroups(limit:50,filter:{datetime_geq:$from,datetime_leq:$to}){dimensions{type} sum{requests}}
    durableObjectsPeriodicGroups(limit:1,filter:{datetime_geq:$from,datetime_leq:$to}){sum{rowsRead rowsWritten inboundWebsocketMsgCount duration}}
    d1AnalyticsAdaptiveGroups(limit:1,filter:{datetime_geq:$from,datetime_leq:$to}){sum{rowsRead rowsWritten}}
  }}}`,variables:{id,from:asOf.slice(0,10)+'T00:00:00Z',to:asOf}})
  const account=data.viewer.accounts[0]
  const totals=groups=>Array.isArray(groups)&&groups.length===0?
    {requests:0,rowsRead:0,rowsWritten:0,inboundWebsocketMsgCount:0,duration:0}:groups[0].sum
  const {requests}=totals(account.workersInvocationsAdaptive)
  const {rowsRead:reads,rowsWritten:writes}=totals(account.d1AnalyticsAdaptiveGroups)
  // Hibernation events appear as invocations, ordinary socket traffic as periodic frames.
  let doRequests=0
  const {rowsRead:doReads,rowsWritten:doWrites,inboundWebsocketMsgCount,duration}=totals(account.durableObjectsPeriodicGroups)
  let frames=inboundWebsocketMsgCount
  for(const {dimensions,sum} of account.durableObjectsInvocationsAdaptiveGroups){
    if(dimensions.type==='hibernation')frames+=sum.requests
    else doRequests+=sum.requests
  }
  if(![requests,reads,writes,doRequests,doReads,doWrites,frames,duration].every(n=>Number.isFinite(n)&&n>=0))throw Error()
  await api(path+'/query',{sql:'INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)',params:['quota',JSON.stringify({asOf,requests,reads,writes,doRequests,doReads,doWrites,frames,duration})]})
  console.log(cfg.name,'UTC snapshot',asOf)
  if(canary){
    // Eight authorized testers, 1 inbound frame/s each, 10 minutes of lag allowance.
    const projected=Math.max(requests/1e5,reads/5e6,writes/1e5,doReads/5e6,doWrites/1e5,
      (doRequests+(frames+8*(remaining+600))/20)/1e5,(duration+(remaining+600)*.128)/13000)
    if(projected>=.60)throw Error()
    console.log('Projected maximum with reserve',Math.ceil(projected*100)+'%')
  }
}
async function run(){
  if(production&&canary)throw Error()
  const finish=Date.now()+7200000
  for(;;){
    const remaining=Math.max(0,(finish-Date.now())/1000)
    await sync(remaining)
    if(!canary||!remaining||process.argv.includes('--check'))return
    await wait(Math.min(remaining*1000,300000))
  }
}
run().catch(()=>{console.error('STOP testing. Check quota headroom, environment, Wrangler login and analytics access.');process.exitCode=1})

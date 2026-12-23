export function page(title:string,content:string,script='',status=200,custom=''){
  const nonce=crypto.randomUUID()
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · SHEC Strangers</title>
<style nonce="${nonce}">${custom||`
*{box-sizing:border-box}body{margin:0 auto;padding:24px 16px;max-width:980px;background:#FAF8FF;color:#201437;font:16px/1.5 system-ui}
header,nav,.row{display:flex;flex-wrap:wrap;align-items:center;gap:10px}header{justify-content:space-between;border-bottom:1px solid #eaded6;padding-bottom:16px}
header b{font-size:22px}h1{font-size:26px}h2{font-size:19px;margin:0 0 12px}
section,article{padding:18px;margin:16px 0;border-radius:16px;background:white;border:1px solid #ebe4de;overflow-wrap:anywhere}
button,select,input{border:1px solid #decfc4;background:white;color:inherit;padding:11px 15px;border-radius:12px;font:inherit}
button{cursor:pointer;font-weight:600}button:hover,button.primary{background:#DDD6FE}button:disabled{opacity:.5}
input{max-width:100%}small{display:block;color:#655d58}p{white-space:pre-wrap}#notice{color:#874431}
`}</style>${custom?content:`<header><b>SHEC Strangers</b>Admin console</header><main><h1>${title}</h1>${content}</main>`}
<script nonce="${nonce}">${script}</script></html>`,{status,headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://accounts.google.com; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'"
  }})
}
const sections=[
  ['overview','Overview','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  ['live','Live Activity','M2 12h5l3-9 4 18 3-9h5'],
  ['reports','Reports','M5 22V4q4-2 8 0t7 0v11q-4 2-7 0t-8 0'],
  ['bans','Ban Management','M5 5l14 14 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'],
  ['support','Support Inbox','M3 5h18v14H3z M3 5l9 8 9-8'],
  ['words','Blocked Words','M4 5h16M4 10h9M4 15h5M21 17a5 5 0 1 1-10 0 5 5 0 1 1 10 0M13 14l6 6'],
  ['access','Administrators','M12 22C3 18 4 12 4 5l8-3 8 3c0 7 1 13-8 17 M9 12l2 2 4-5'],
  ['quota','Quota & Usage','M21 14a9 9 0 1 1-11-11v11z M14 2v8h8a9 9 0 0 0-8-8'],
  ['settings','Settings','M3 7h4m4 0h10M3 17h10m4 0h4 M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0']
]
const icon=(d:string)=>`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const styles=`
.trends{margin-top:20px}
.trends .filters{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
.trends .filters button{padding:7px 10px}
.trends .bars[hidden]{display:none}
.trends .bars{display:flex;align-items:end;height:168px;margin:14px 0 4px;border-bottom:1px solid #dae2ed;background:repeating-linear-gradient(to top,transparent 0 41px,#edf1f6 41px 42px)}
.trends .bars button{flex:1;height:100%;min-width:0;padding:0;border:none;background:transparent;justify-content:center}
.trends .bars svg{width:80%;max-width:56px;height:100%;fill:#627daa}
.trends .bars button:hover svg,.trends .bars button[aria-pressed=true] svg{fill:#e79361}
.trends .bars button[aria-pressed=true]{background:#ffefe580}
.trends .bars button{color:#79859a}
.trends .reading{margin-top:12px;background:#f6f8fc;padding:10px;border-radius:10px}

.word-field{width:100%;min-width:0;display:block;margin:8px 0 14px;padding:12px;border:1px solid #ccd4df;border-radius:10px;font:inherit;color:inherit;resize:vertical}
.word-list{max-height:50vh;overflow:auto}
*{box-sizing:border-box}
body{margin:0;background:#f5f7fb;color:#17253e;font:14px/1.55 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
aside{background:#111e36;color:white;width:238px;position:fixed;inset:0 auto 0 0;display:flex;flex-direction:column;padding:26px 16px;overflow:auto;z-index:3}
.brand,button,a,.row,.user,.badge,header{display:flex;align-items:center;gap:10px}
.brand{font-weight:750;font-size:21px;letter-spacing:-.7px;padding:0 9px 30px}
.brand span,.avatar,.glyph{display:grid;place-items:center;background:#DDD6FE;color:#253149;border-radius:12px;width:36px;height:36px;flex-shrink:0}
.brand span{border-bottom-left-radius:3px}
nav small{display:block;color:#94a5c2;letter-spacing:1.7px;font-size:10px;font-weight:700;margin:20px 13px 10px}
a{text-decoration:none;color:inherit}
nav a,aside button{padding:12px 13px;gap:13px;border-radius:10px;color:#c5d0e4;margin:4px 0;font-weight:500}
nav a:hover,aside button:hover{background:#25354f}
nav a[aria-current]{background:#DDD6FE;color:#17253e;font-weight:650}
aside footer{margin-top:auto;padding-top:32px}
.user{border-top:1px solid #31405a;padding:20px 8px 8px}
.user small{display:block;color:#a7b6ce}
.avatar{border-radius:50%;font-weight:700;background:#314460;color:#DDD6FE}
main{margin-left:238px}
header{background:white;min-height:68px;border-bottom:1px solid #e2e7ef;padding:12px 4%;gap:14px}
header span{color:#65748a}
header .badge{margin-left:auto}
.wrap{max-width:1280px;margin:auto;padding:30px 4% 52px}
.row{flex-wrap:wrap;justify-content:space-between}
h1,h2,p{margin:0}
h1{font-size:29px;letter-spacing:-1px}
h2{font-size:17px;letter-spacing:-.35px}
small,p{color:#5a6980;font-size:13px}
button,select{background:white;color:#22314a;border:1px solid #dce2ec;border-radius:9px;padding:9px 14px;font:600 13px/1.45 "Segoe UI",system-ui,sans-serif;cursor:pointer;min-height:40px}
button:hover{background:#f2f5fa}
button:disabled{opacity:.5;cursor:default}
aside button{background:none;border:none;width:100%}
.primary{background:#DDD6FE;border-color:#A78BFA}
.primary:hover{background:#ffcfb0}
.danger{color:#a23146;background:#fff6f6;border-color:#f3d1d6}
:focus-visible{outline:3px solid #608ce2;outline-offset:2px}
.metrics,.split{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:16px}
.split{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:20px}
section,article,dialog{background:white;border:1px solid #e2e7ef;border-radius:16px;box-shadow:0 3px 9px #13264404;padding:21px;overflow-wrap:anywhere;min-width:0}
section+section,article+article{margin-top:14px}
.split section{margin:0}
.metrics strong{font-size:31px;letter-spacing:-1px;display:block;margin-top:10px}
.metrics b{color:#465670;font-weight:600}
.glyph{background:#fff0e6;color:#854e34}
.metrics article{margin:0;padding:16px 19px}
article:nth-child(2) .glyph{background:#eef2ff;color:#5364a4}
article:nth-child(3) .glyph{background:#e3f6ef;color:#22755a}
article:nth-child(4) .glyph{background:#f3eefe;color:#73569a}
.line{border-top:1px solid #edf0f5;padding:16px 0;margin-top:10px}
.line+.line{margin:0}
.line:last-child{padding-bottom:0}
.line b{min-width:0}.line a{font-weight:600}
.line a:hover{text-decoration:underline}
.badge{font-weight:600;font-size:12px;border-radius:20px;padding:5px 11px;background:#fff1e6;color:#814820;display:inline-flex;gap:6px}
.badge:before{content:"";width:7px;height:7px;background:currentColor;border-radius:50%}
.good{color:#15664e;background:#e3f7ef}
progress{display:block;width:100%;height:8px;border:none;border-radius:20px;overflow:hidden;margin-top:10px;background:#edf1f6;accent-color:#f3b28d}
progress::-webkit-progress-bar{background:#edf1f6}
progress::-webkit-progress-value{background:#f3b28d;border-radius:20px}
.note{margin:16px 0;white-space:pre-wrap}
#notice:not(:empty){margin:14px 0;padding:12px;border-radius:10px;background:#fff0e6}
#view{margin-top:24px}
.empty{text-align:center;padding:48px 18px}
.empty button{margin:16px auto 0}
dialog{color:inherit;width:min(400px,92vw);padding:26px}
dialog::backdrop,#shade{background:#091a3266}
dialog .row{justify-content:flex-end}
#menu,#shade,#close{display:none}
@media(max-width:1000px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:800px){
aside{display:none;width:min(290px,90vw)}
.open aside,.open #shade{display:flex}
#shade{position:fixed;inset:0;z-index:2}
#menu,#close{display:flex;padding:8px}
#close{margin:0 0 0 auto;width:auto}
main{margin:0}
header{padding:10px 16px;min-height:60px}
}
@media(max-width:600px){
header span{display:none}
.wrap{padding:20px 15px}
h1{font-size:23px}
.split{grid-template-columns:1fr}
.metrics,.split{gap:10px}
.metrics article,section,article{padding:15px}
.metrics strong{font-size:26px}
.glyph{height:28px;width:28px;border-radius:8px}
.metrics b{font-size:13px}
#refresh{padding:8px}
}
@media(max-width:375px){.metrics .glyph{display:none}}
`
export function dashboard(csrf:string,owner:boolean,support=false,staging=false){
  const role=owner?'Owner':'Administrator'
  const links=sections.filter(([id])=>(owner||id!=='access')&&(support||id!=='support')).map(([id,name,d])=>
    (id==='overview'?'<small>WORKSPACE</small>':id==='reports'?'<small>MODERATION</small>':id==='quota'?'<small>SYSTEM</small>':'')+
    `<a href="#${id}">${icon(d)}${name}</a>`).join('')
  const content=`<div id="shade"></div><aside id="side" aria-label="Admin menu">
    <div class="brand"><span>${icon('M5 8h14M5 12h10M5 16h6')}</span>SHEC Strangers<button id="close" aria-label="Close menu">✕</button></div>
    <nav>${links}</nav><footer><div class="user"><span class="avatar">${role[0]}</span><div><b>${role}</b><small>Admin console</small></div></div>
    <button id="exit">${icon('M10 3H4v18h6 M10 12h12m-5-5 5 5-5 5')}Sign out</button></footer></aside>
    <main><header><button id="menu" aria-label="Open menu" aria-controls="side" aria-expanded="false">${icon('M3 5h18M3 12h18M3 19h18')}</button>
    <b>SHEC Strangers</b><span>/</span><span>Admin console</span><div class="badge">${staging?'Staging':'Production'}</div></header>
    <div class="wrap"><div class="row"><h1 id="title">Overview</h1>
    <button id="refresh">${icon('M20 4v6h-6 M4 20v-6h6 M20 10a8 8 0 0 0-15-2 M4 14a8 8 0 0 0 15 2')}Refresh</button></div>
    <p id="stamp"></p><div role="status" id="notice"></div><div id="view" aria-live="polite"></div></div></main>
    <dialog aria-labelledby="question"><h2 id="question"></h2><p class="note" id="warning"></p><form method="dialog" class="row"><button autofocus value="cancel">Cancel</button><button class="primary" value="ok">Confirm</button></form></dialog>`
  return page('Admin console',content,`
const el=id=>document.getElementById(id)
const view=el('view'),links=Array.from(document.querySelectorAll('nav a'))
const zone=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})
const local=value=>zone.format(new Date(value))+' Dhaka'
const num=value=>Number(value).toLocaleString('en-US')
const offsets={reports:0,bans:0,support:0}
let wordPage=1,wordQuery=''
let version=0
function add(parent,tag,text='',cls=''){
  const item=document.createElement(tag)
  item.textContent=text
  item.className=cls
  parent.append(item)
  return item
}
function button(parent,text,fn,disabled=false,cls=''){
  const b=add(parent,'button',text,cls)
  b.disabled=disabled
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch{el('notice').textContent='Action failed. Refresh before retrying.'}finally{b.disabled=disabled}}
}
async function api(path,data){
  const result=await fetch('/api/admin/'+path,data?{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':'${csrf}'},body:JSON.stringify(data)}:{})
  if(result.status===401||result.status===403){location.replace('/admin');throw Error()}
  if(path==='words'&&result.status===409){el('notice').textContent='Dictionary changed. Refresh before retrying.';return null}
  if(path==='words'&&result.status===400){el('notice').textContent='Check entry lengths, batch size and dictionary limits.';return null}
  if(!result.ok)throw Error()
  return result.status===204?null:result.json()
}
async function act(path,data,label,warning){
  if(document.body.classList.contains('open'))menu(false)
  const modal=document.querySelector('dialog')
  el('question').textContent=label+'?'
  el('warning').textContent=warning
  modal.returnValue='cancel'
  modal.showModal()
  await new Promise(resolve=>modal.onclose=resolve)
  if(modal.returnValue!=='ok')return
  const result=await api(path,data)
  if(path==='words'&&!result)return
  if(path==='logout'){location.replace('/admin');return}
  if(await refresh())el('notice').textContent='Changes saved.'
}
function panel(root,title){
  const card=add(root,'section')
  add(card,'h2',title)
  return card
}
function empty(root,title,text){
  const card=panel(root,title)
  card.className='empty'
  add(card,'p',text)
  return card
}
function cards(root,data,labels){
  const grid=add(root,'div','','metrics')
  labels.forEach(([key,label,icon,period])=>{
    const card=add(grid,'article')
    const top=add(card,'div','','row')
    add(top,'b',label)
    add(top,'span','','glyph').append(document.querySelector('nav a[href="#'+icon+'"] svg').cloneNode(true))
    add(card,'strong',num(data.metrics[key]))
    add(card,'small',period)
  })
}
function usage(root,data,cloud){
  for(const [label,[used,max]] of Object.entries(data.limits)){
    if(label.includes('UTC')!==cloud)continue
    const block=add(root,'div','','line')
    const row=add(block,'div','','row')
    add(row,'b',label)
    add(row,'small',num(used)+' / '+num(max))
    const p=add(block,'progress')
    p.max=max;p.value=used;p.setAttribute('aria-label',label)
  }
}
function pressure(root,c){
  if(c.tier==='normal')return
  const text={warning:'70% warning · quota running low',restricted:'85% restriction · existing chats only',emergency:'95% emergency · chat paused for essential operations'}
  add(root,'p',text[c.tier]+' ('+c.percent+'% estimated)','note')
}
function status(root,data){
  pressure(root,data.capacity)
  const paused=data.maintenance||['restricted','emergency'].includes(data.capacity.tier)
  add(root,'span',paused?'New matching paused':'Matching enabled','badge'+(paused?'':' good'))
}
let metric='sessions',period=7
function trends(root,history){
  const card=panel(root,'Daily activity')
  card.className='trends'
  const range=add(card,'select')
  range.setAttribute('aria-label','Date range')
  for(const n of [7,14,30])add(range,'option','Last '+n+' days').value=n
  range.value=period
  const heading=add(card,'div','','row')
  heading.append(card.querySelector('h2'),range)
  const labels={sessions:'New sessions',matches:'Chat matches',peak:'Peak online'}
  const filters=add(card,'div','','filters')
  const summary=add(card,'div','','row')
  const bars=add(card,'div','','bars')
  const dates=add(card,'div','','row')
  const reading=add(card,'p','','reading')
  reading.setAttribute('aria-live','polite')
  add(card,'p','UTC days · Today is partial. Sessions count chat starts, not unique visitors or page views. Peak online counts simultaneous connections from tracking start. Dashes indicate missing records.','note')
  function draw(){
    for(const el of [filters,summary,bars,dates])el.replaceChildren()
    for(const [key,label] of Object.entries(labels)){
      const button=add(filters,'button',label,key===metric?'primary':'')
      button.setAttribute('aria-pressed',String(key===metric))
      button.onclick=()=>{metric=key;draw();filters.querySelector('.primary').focus()}
    }
    const rows=history.slice(-period)
    const recorded=rows.filter(row=>row[metric]!=null)
    const best=recorded.sort((a,b)=>b[metric]-a[metric])[0]
    if(!best){reading.textContent='No records yet for this period.';bars.hidden=true;return}
    bars.hidden=false
    const max=best[metric]
    add(summary,'strong','Highest · '+num(max)+' on '+best.day)
    if(metric!=='peak')add(summary,'small','Recorded total · '+num(recorded.reduce((sum,row)=>sum+row[metric],0)))
    const format=row=>row.day+' · '+Object.entries(labels).map(([key,label])=>label+' '+(row[key]==null?'—':num(row[key]))).join(' · ')
    for(const row of rows){
      const value=row[metric]
      const btn=add(bars,'button',value==null?'–':'')
      btn.title=format(row)
      btn.setAttribute('aria-label',btn.title)
      if(value!=null){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
        svg.setAttribute('viewBox','0 0 40 160')
        svg.setAttribute('preserveAspectRatio','none')
        const rect=document.createElementNS(svg.namespaceURI,'rect')
        const height=value?Math.max(3,155*value/max):1
        for(const [k,v] of Object.entries({width:40,height,y:160-height,rx:3}))rect.setAttribute(k,v)
        svg.append(rect)
        btn.append(svg)
      }
      btn.onclick=btn.onfocus=()=>{
        for(const child of bars.children)child.setAttribute('aria-pressed',String(child===btn))
        reading.textContent=btn.title
      }
    }
    for(const index of [0,Math.floor(rows.length/2),rows.length-1])add(dates,'small',rows[index].day.slice(5))
    bars.lastElementChild.click()
  }
  range.onchange=()=>{period=Number(range.value);draw()}
  draw()
}
function stats(root,data,id){
  if(id==='quota'){
    const cap=panel(root,'Estimated remaining capacity')
    const c=data.capacity
    pressure(cap,c)
    add(cap,'p',data.maintenance?'Maintenance active':c.warning==='paused'?'New admissions paused':c.warning==='limited'?'Capacity limited':'Accepting new chats','note')
    add(cap,'b',num(data.maintenance?0:c.available)+' free connection slots · '+num(c.remaining)+' estimated session admissions remaining')
    add(cap,'p',num(c.units)+' estimated DO request units and '+num(c.writes)+' estimated row writes left in the UTC daily safety budget.','note')
    add(cap,'small','15-minute estimate at 0.3 incoming frames per user per second. Admission and rate limits still apply.')
    const cloud=panel(root,'Cloudflare account')
    if(data.asOf){
      add(cloud,'p','Usage period · '+new Date(data.asOf).toISOString().slice(0,10)+' UTC')
      if(!c.observed)add(cloud,'p','Previous UTC day. Current account usage unavailable.','note')
      if(data.doRequests!=null)add(cloud,'p',num(data.doRequests)+' non-hibernation DO invocations · '+num(data.frames)+' WebSocket events (including hibernation)','note')
      usage(cloud,data,true)
      if(Date.now()-Date.parse(data.asOf)>900000||data.asOf.slice(0,10)!==new Date().toISOString().slice(0,10))
        add(cloud,'p','Stale quota data. Run the operator sync before admitting more testers.','note')
      add(cloud,'p','Snapshot captured '+local(data.asOf)+'. Refresh reads the last saved snapshot.','note')
    }else add(cloud,'p','No Cloudflare snapshot available.','note')
    usage(panel(root,'Admission limits'),data,false)
    return
  }
  if(id==='settings'){
    const box=panel(root,'Maintenance mode')
    const row=add(box,'div','','row line')
    status(row,data)
    const label=data.maintenance?'Resume matching':'Pause matching'
    button(row,label,()=>act('maintenance',{enabled:!data.maintenance},label,data.maintenance?'New sessions can join the queue again.':'This clears the waiting queue. Active conversations can continue.'),false,'primary')
    add(box,'p','Pausing stops new matches without ending active chats.','note')
    const display=panel(root,'Time and access')
    add(display,'p','Local timestamps · Asia/Dhaka  /  Daily totals and quota periods · UTC','line')
    add(display,'p','Google sign-in and two-factor authentication required. Audit log viewing is unavailable.')
    return
  }
  cards(root,data,[['Connected','Connected','live','Now'],['Waiting','Waiting','overview','In queue'],['Sessions','Sessions','quota','Today · UTC'],['Matches','Matches','live','Today · UTC']])
  if(id==='overview'&&data.history)trends(root,data.history)
  const split=add(root,'div','','split')
  if(id==='overview'){
    const mod=panel(split,'Moderation')
    for(const [label,target] of [['Open reports','reports'],['Active bans','bans']]){
      const row=add(mod,'div','','row line')
      add(row,'a',label+'  →').href='#'+target
      add(row,'b',num(data.metrics[label]))
    }
  }else{
    const live=panel(split,'Matchmaking')
    status(add(live,'div','','line'),data)
    add(live,'p','Aggregate counts only. Refresh for the latest activity.','note')
  }
  const cap=panel(split,'Admission capacity')
  usage(cap,data,false)
  if(id==='overview'){
    const row=add(root,'section','','row note')
    status(row,data)
    if(data.capacity.warning!=='normal')add(row,'span',data.capacity.warning==='paused'?'Admission paused':'Limited capacity','badge')
    add(row,'a','View quota & usage  →').href='#quota'
  }
  add(root,'p','Daily totals reset at 00:00 UTC.','note')
}
function inbox(root,data){
  const box=panel(root,'support@shecstrangers.online')
  const unread=add(box,'span',data.unread+' unread','badge')
  add(box,'p','Inbox copies expire after 30 days. Sender names and addresses may be spoofed. Treat links as untrusted.','note')
  if(!data.rows.length)add(box,'p','No support messages.')
  for(const mail of data.rows){
    const item=add(root,'article')
    const top=add(item,'div','','row')
    add(top,'h2',mail.subject||'(No subject)')
    const state=add(top,'span','','badge')
    const status=()=>state.textContent=(mail.opened?'Read':'Unread')+(mail.resolved?' · Resolved':'')
    status()
    add(item,'b',mail.sender)
    add(item,'small',local(mail.received))
    const content=add(item,'p')
    content.hidden=true
    content.dir='auto'
    const bar=add(item,'div','','row line')
    const run=action=>api('support',{id:mail.id,action})
    button(bar,'Open',async()=>{
      if(content.hidden){
        const result=await run('open')
        content.textContent=result.content||'(Empty message)'
        if(!mail.opened){mail.opened=1;unread.textContent=(--data.unread)+' unread';status()}
      }
      content.hidden=!content.hidden
      bar.firstChild.textContent=content.hidden?'Open':'Close'
    })
    button(bar,'Mark unread',async()=>{await run('unread');await refresh()})
    button(bar,mail.resolved?'Reopen':'Resolve',async()=>{await run(mail.resolved?'reopen':'resolve');await refresh()})
    button(bar,'Delete',()=>act('support',{id:mail.id,action:'delete'},'Delete support email','Removes the shared dashboard copy only. The Gmail copy is unaffected.'),false,'danger')
  }
  const pager=add(root,'div','','row')
  if(offsets.support||data.more){
    button(pager,'Previous',()=>{offsets.support-=25;return refresh()},!offsets.support)
    button(pager,'Next',()=>{offsets.support+=25;return refresh()},!data.more)
  }
}
function records(root,rows,name){
  const report=name==='reports',offset=offsets[name]
  if(!rows.length)empty(root,offset?'No more records':report?'No reports':'No active bans',offset?'Go to the previous page.':report?'Submitted reports will appear here.':'There are no sessions currently banned.')
  const labels={escalation:'Permanent ban review',abuse:'Harassment or abuse',sexual:'Inappropriate content',spam:'Spam or scam',underage:'Suspected underage user',threat:'Threats or illegal activity',other:'Other'}
  for(const row of rows){
    const item=add(root,'article')
    const top=add(item,'div','','row')
    add(top,'h2',report?labels[row.category]||'Other':'Session ban')
    add(top,'span',report?(row.reviewed?'Reviewed':'Open'):(row.expires?'Temporary':'Permanent'),'badge'+(report&&row.reviewed?' good':''))
    add(item,'small',local(row.created)+' · Session '+row.subject)
    if(report){
      add(item,'p',row.details||'No details provided.','note')
      const bar=add(item,'div','','row line')
      button(bar,'Mark reviewed',()=>act('review',{id:row.id},'Mark reviewed','This report will leave the open count.'),!!row.reviewed)
      const controls=add(bar,'div','','row')
      const duration=add(controls,'select')
      duration.setAttribute('aria-label','Ban length')
      for(const [label,value] of [['1 hour',3600],['1 day',86400],['7 days',604800],['Permanent',0]])add(duration,'option',label).value=value
      button(controls,'Ban',()=>act('ban',{id:row.id,seconds:Number(duration.value)||null},'Ban this session',duration.selectedOptions[0].text+' · '+row.subject),false,'danger')
    }else{
      const bar=add(item,'div','','row line')
      add(bar,'p',row.expires?'Expires '+local(row.expires):'No expiry')
      button(bar,'Unban',()=>act('unban',{id:row.subject},'Remove ban','Restore access for session '+row.subject))
    }
  }
  if(offset||rows.length===25){
    const pager=add(root,'div','','row note')
    for(const [label,delta] of [['Previous',-25],['Next',25]])button(pager,label,()=>{offsets[name]+=delta;return refresh()},delta<0?!offset:rows.length<25)
  }
}
function access(root,items){
  const box=panel(root,'${owner?'Administrator access':''}')
  add(box,'p','Only the owner can change access. Each administrator uses a separate authenticator.')
  if(!items.length)add(box,'p','No administrators configured.','note')
  for(const item of items){
    const row=add(box,'div','','row line')
    add(row,'b',item.email)
    const controls=add(row,'div','','row')
    add(controls,'span',item.enabled?'Enabled':'Disabled','badge'+(item.enabled?' good':''))
    const label=item.enabled?'Disable':'Enable'
    button(controls,label,()=>act('access',{target:item.account,enabled:!item.enabled},label+' '+item.email,item.enabled?'Active and pending sessions will be revoked.':'Google sign-in and MFA will be required.'),false,item.enabled?'danger':'primary')
  }
}
function words(root,data){
  const field=(box,label,tag,max)=>{
    const wrap=add(box,'label',label)
    const input=add(wrap,tag,'','word-field')
    input.maxLength=max
    input.autocomplete='off'
    input.spellcheck=false
    return input
  }
  const box=panel(root,'Custom dictionary')
  add(box,'p','Built-in filters always apply. Add up to 500 entries at once, separated by commas or new lines. Each entry can contain up to 8 words and 80 characters.','note')
  const draft=field(box,'Words or phrases','textarea',50000)
  draft.rows=3
  const change=(action,text)=>({action,text,version:data.version})
  const tools=add(box,'div','','row')
  button(tools,'Add entries',async()=>{
    const result=await api('words',change('add',draft.value))
    if(result&&await refresh())el('notice').textContent=result.changed?result.changed+' added. Duplicates skipped.':'All entries already exist.'
  },false,'primary')
  const file=add(box,'input')
  file.type='file'
  file.accept='.txt,text/plain'
  file.hidden=true
  button(tools,'Import TXT',()=>{file.value='';file.click()})
  const download=add(tools,'a','Export TXT')
  download.href='/api/admin/words?export=1'
  download.download='blocked-words.txt'
  const help=add(box,'p','UTF-8 TXT, one entry per line. Disabled entries use #disabled followed by a tab.','note')
  file.onchange=async()=>{
    const source=file.files[0]
    if(!source)return
    let saved=0
    try{
      if(!source.name.toLowerCase().endsWith('.txt')||source.size>3000000)throw Error()
      const lines=new TextDecoder('utf-8',{fatal:true}).decode(await source.arrayBuffer()).split(/[\\r\\n,]+/).filter(s=>s.trim())
      if(!lines.length||lines.length>10000)throw Error()
      if(!confirm('Import '+lines.length+' entries in batches of 500? Existing entries keep their status.'))return
      let revision=data.version
      for(let i=0;i<lines.length;i+=500){
        help.textContent='Importing batch '+(i/500+1)+' of '+Math.ceil(lines.length/500)
        const result=await api('words',{action:'add',version:revision,text:lines.slice(i,i+500).join('\\n')})
        if(!result)throw Error()
        if(result.changed)revision++
        saved+=result.changed
      }
      if(await refresh())el('notice').textContent=saved+' added. Duplicates skipped.'
    }catch{
      help.textContent='Import stopped. '+saved+' added. Check file, capacity and entry limits, then refresh.'
    }
  }
  const test=panel(root,'Message tester')
  const sample=field(test,'Sample message','textarea',1000)
  const row=add(test,'div','','row')
  const answer=add(row,'span')
  answer.setAttribute('role','status')
  sample.oninput=()=>{answer.textContent=''}
  button(row,'Test message',async()=>{
    answer.textContent=''
    const text=sample.value
    if(!text.trim()){answer.textContent='Enter a message.';return}
    const result=await api('words',change('test',text))
    if(result&&sample.value===text)answer.textContent=result.blocked?'Blocked':'Allowed'
  },false,'primary')
  const list=panel(root,'Custom entries · '+data.total+' / 10,000')
  const search=field(list,'Search entries','input',80)
  search.type='search'
  search.value=wordQuery
  const nav=add(list,'div','','row')
  const rows=add(list,'div','','word-list')
  let ticket=0,timer
  async function go(page){
    const request=++ticket
    try{
      const next=await api('words',{action:'page',page,text:search.value})
      if(request!==ticket||!list.isConnected)return
      if(!next||next.version!==data.version){el('notice').textContent='Dictionary changed. Refresh before retrying.';return}
      wordQuery=search.value
      render(next)
    }catch{el('notice').textContent='Unable to load entries. Refresh and retry.'}
  }
  function render(view){
    wordPage=view.page
    nav.replaceChildren()
    button(nav,'Previous',()=>go(view.page-1),view.page<=1)
    add(nav,'span','Page '+view.page+' of '+view.pages)
    button(nav,'Next',()=>go(view.page+1),view.page>=view.pages)
    rows.replaceChildren()
    for(const {term,enabled} of view.entries){
      const item=add(rows,'div','','row line')
      add(item,'b',term)
      const controls=add(item,'div','','row')
      add(controls,'span',enabled?'Enabled':'Disabled','badge'+(enabled?' good':''))
      const label=enabled?'Disable':'Enable'
      button(controls,label,()=>act('words',change(label.toLowerCase(),term),label+' “'+term+'”','This applies to all active chats.'))
      button(controls,'Delete',()=>act('words',change('delete',term),'Delete “'+term+'”','This removes the custom entry. Built-in filters stay active.'),false,'danger')
    }
    if(!rows.childElementCount)add(rows,'p',search.value?'No matching entries.':'No custom entries yet.','note')
  }
  render(data)
  search.oninput=()=>{ticket++;clearTimeout(timer);timer=setTimeout(()=>go(1),300)}
}
async function refresh(){
  const ticket=++version
  const active=links.find(link=>link.hash===location.hash)||links[0]
  const id=active.hash.slice(1)
  links.forEach(link=>link===active?link.setAttribute('aria-current','page'):link.removeAttribute('aria-current'))
  el('title').textContent=active.textContent
  el('stamp').textContent=el('notice').textContent=''
  view.replaceChildren()
  add(view,'section','Loading…','empty')
  view.setAttribute('aria-busy','true')
  el('refresh').disabled=true
  const root=document.createDocumentFragment()
  try{
    const list=id==='reports'||id==='bans'||id==='support'
    const data=id==='words'?await api('words',{action:'page',page:wordPage,text:wordQuery}):await api(list?id+'?offset='+offsets[id]:id==='access'?id:'stats')
    if(ticket!==version)return false
    if(id==='support')inbox(root,data)
    else if(list)records(root,data,id)
    else if(id==='words')words(root,data)
    else if(id==='access')access(root,data)
    else stats(root,data,id)
    view.replaceChildren(root)
    el('stamp').textContent='Last refreshed · '+local(Date.now())
    return true
  }catch{
    if(ticket!==version)return false
    view.replaceChildren()
    button(empty(view,'Unable to load','Check your connection and try again.'),'Retry',refresh)
    return false
  }finally{
    if(ticket===version){view.removeAttribute('aria-busy');el('refresh').disabled=false}
  }
}
function menu(open){
  document.body.classList.toggle('open',open)
  el('menu').setAttribute('aria-expanded',String(open))
  document.querySelector('main').inert=open
  if(open)el('close').focus()
  else el('menu').focus()
}
el('menu').onclick=()=>menu(true)
el('shade').onclick=el('close').onclick=()=>menu(false)
links.forEach(link=>link.onclick=()=>{if(document.body.classList.contains('open'))menu(false)})
addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog').open&&document.body.classList.contains('open'))menu(false)})
matchMedia('(max-width:800px)').onchange=()=>menu(false)
addEventListener('hashchange',()=>{scrollTo(0,0);refresh()})
el('refresh').onclick=refresh
el('exit').onclick=()=>act('logout',{},'Sign out','You will need Google and your authenticator to return.').catch(()=>{el('notice').textContent='Sign out failed. Try again.'})
refresh()
`,200,styles)
}

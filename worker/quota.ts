import type {Env} from './index'

export type Snapshot={asOf:string;requests:number;reads:number;writes:number;doRequests?:number;frames?:number;doReads?:number;doWrites?:number;duration?:number}
type Meter={day:number;units:number;writes:number}
const utcDay=()=>Math.floor(Date.now()/86400000)
export const sessionLimit=(env:Env)=>Number(env.MAX_SESSIONS??Number(env.MAX_CONNECTIONS)*5)

// Single-shard admission guard, not a billing meter. Reserve chunks before use so
// eviction can waste a partial chunk but cannot reset the daily counter.
export class Budget {
  private meter:Meter
  private credits={frames:0,calls:0,writes:0}
  private kv:DurableObjectStorage['kv']
  private env:Env
  private snapshot?:Snapshot
  constructor(kv:DurableObjectStorage['kv'],env:Env){
    this.kv=kv
    this.env=env
    this.meter=kv.get<Meter>('daily-budget')??{day:utcDay(),units:0,writes:0}
  }
  private roll(){
    if(this.meter.day===utcDay())return
    this.meter={day:utcDay(),units:0,writes:0}
    this.credits={frames:0,calls:0,writes:0}
  }
  observe(snapshot?:Snapshot){
    this.roll()
    if(!snapshot?.asOf||Math.floor(Date.parse(snapshot.asOf)/86400000)!==this.meter.day)return
    this.snapshot=snapshot
    // Use a high-water mark, never add two overlapping measurements.
    const units=(snapshot.doRequests??0)+Math.ceil((snapshot.frames??0)/20)
    if(units>this.meter.units||(snapshot.doWrites??0)>this.meter.writes){
      this.meter.units=Math.max(units,this.meter.units)
      this.meter.writes=Math.max(snapshot.doWrites??0,this.meter.writes)
      this.kv.put('daily-budget',this.meter)
    }
  }
  charge(kind:'frames'|'calls'|'writes',amount=1){
    this.roll()
    if((this.credits[kind]-=amount)>=0)return
    const block=kind==='frames'?1000:kind==='calls'?32:128
    this.credits[kind]+=block
    if(kind==='writes')this.meter.writes+=block
    else this.meter.units+=kind==='frames'?block/20:block
    this.meter.writes++
    this.kv.put('daily-budget',this.meter)
  }
  pressure(){
    this.roll()
    const snap=this.snapshot
    const current=snap&&Math.floor(Date.parse(snap.asOf)/86400000)===this.meter.day?snap:undefined
    const ratio=Math.max(this.meter.units/100000,this.meter.writes/100000,
      (current?.requests??0)/100000,(current?.reads??0)/5000000,(current?.writes??0)/100000,
      (current?.doReads??0)/5000000,(current?.duration??0)/13000)
    const tier=ratio>=.95?'emergency':ratio>=.85?'restricted':ratio>=.70?'warning':'normal'
    return {tier,percent:Math.floor(ratio*1000)/10,observed:!!current}
  }
  capacity(live:number,sessions:number){
    const pressure=this.pressure()
    const blocked=pressure.tier==='restricted'||pressure.tier==='emergency'
    const units=Math.max(0,Number(this.env.DAILY_DO_UNITS??85000)-this.meter.units)
    const writes=Math.max(0,Number(this.env.DAILY_DO_WRITES??85000)-this.meter.writes)
    // 15 minutes at 0.3 inbound frames/s plus reconnect and join headroom.
    const ceiling=blocked?0:Math.min(Number(this.env.MAX_CONNECTIONS),Math.floor(units/18),Math.floor(writes/8))
    const available=Math.max(0,ceiling-live)
    const remaining=Math.max(0,Math.min(sessionLimit(this.env)-sessions,Math.floor((writes-live*8)/30)))
    return {...pressure,available,ceiling,remaining:blocked?0:remaining,units,writes,
      warning:available===0||!remaining?'paused':pressure.tier==='warning'||ceiling<Number(this.env.MAX_CONNECTIONS)||available<=ceiling/10?'limited':'normal'}
  }
}

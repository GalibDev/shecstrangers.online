const rate=8000
export const effects=[
  ['রোবট','Robot'],['চিপমাঙ্ক','Chipmunk'],['মনস্টার','Monster'],['এলিয়েন','Alien'],
  ['ভূত','Ghost'],['ভালুক','Bear'],['পুরোনো রেডিও','Old radio'],['ছদ্মকণ্ঠ','Masked']
] as const

// Overlapping pitch-shifted grains keep the clip duration fixed.
export function transform(samples:Float32Array,sourceRate:number,effect:number){
  const n=Math.min(120000,Math.floor(samples.length*rate/sourceRate))
  const input=new Float32Array(n),out=new Float32Array(n)
  for(let i=0,start=0;i<n;i++){
    const end=Math.floor((i+1)*sourceRate/rate)
    let sum=0
    for(let j=start;j<end;j++)sum+=samples[j]
    input[i]=sum/(end-start)
    start=end
  }
  const speed=[.94,1.48,.69,1.22,1.09,.81,1.04,1.26][effect]
  let low=0,high=0,peak=.05
  for(let i=0;i<n;i++){
    const t=i/rate
    const grain=(offset:number)=>{
      const phase=(i+offset)%320
      const pos=i+(phase-160)*(speed-1)
      const j=Math.floor(pos)
      return ((input[j]||0)*(1-pos+j)+(input[j+1]||0)*(pos-j))*(.5-.5*Math.cos(phase*Math.PI/160))
    }
    let x=grain(0)+grain(160)
    low+=.28*(x-low)
    high+=.7*(x-high)
    switch(effect){
      case 0:x*=Math.sign(Math.sin(2*Math.PI*45*t));break
      case 1:x*=1.3;break
      case 2:x=Math.tanh(4*x)+.28*(out[i-600]||0);break
      case 3:x*=Math.cos(370*t+6*Math.sin(29*t));break
      case 4:x=x*(.7+.3*Math.sin(21*t))+.52*(out[i-1750]||0);break
      case 5:x=low;break
      case 6:x=Math.round(Math.tanh(6*(high-low))*28)/28;break
      case 7:x*=.55+.45*Math.cos(161*t);break
    }
    out[i]=x
    peak=Math.max(peak,Math.abs(x))
  }
  // Logarithmic 8-bit PCM, complete base64 triples only.
  let bytes=''
  for(let i=0;i<n-n%3;i++){
    const x=out[i]*.78/peak
    bytes+=String.fromCharCode(128+Math.round(Math.sign(x)*127*Math.log1p(255*Math.abs(x))/Math.log(256)))
  }
  return btoa(bytes)
}

export function play(ctx:AudioContext,audio:string){
  const bytes=atob(audio)
  const buffer=ctx.createBuffer(1,bytes.length,rate)
  const pcm=buffer.getChannelData(0)
  for(let i=0;i<bytes.length;i++){
    const x=(bytes.charCodeAt(i)-128)/127
    pcm[i]=.7*Math.sign(x)*(256**Math.abs(x)-1)/255
  }
  const node=ctx.createBufferSource()
  node.buffer=buffer
  node.connect(ctx.destination)
  node.start()
  return node
}

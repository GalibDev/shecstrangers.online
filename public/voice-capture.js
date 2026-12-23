// Capture mono audio in bounded chunks. No microphone input is connected to output.
class Capture extends AudioWorkletProcessor {
  constructor(){
    super()
    this.remaining=sampleRate*15
    this.chunk=new Float32Array(4096)
    this.used=0
    this.port.onmessage=()=>this.flush(true)
  }
  flush(done){
    this.port.postMessage({samples:this.chunk.slice(0,this.used),done})
    this.used=0
    if(done)this.remaining=0
  }
  process(inputs){
    if(!this.remaining)return false
    const input=inputs[0]?.[0]
    if(input)for(const value of input){
      this.chunk[this.used++]=value
      if(!--this.remaining){this.flush(true);return false}
      if(this.used===this.chunk.length)this.flush(false)
    }
    return true
  }
}
registerProcessor('voice-capture',Capture)

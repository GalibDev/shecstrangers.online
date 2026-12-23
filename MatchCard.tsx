import {useEffect,useRef,useState} from 'react'
import {Download,Share2,X} from 'lucide-react'
import {rounds} from './protocol'

function draw(score:number,bn:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1080
  const c=canvas.getContext('2d')!
  const gradient=c.createLinearGradient(0,0,1080,1080)
  gradient.addColorStop(0,'#f5f3ff')
  gradient.addColorStop(1,'#c4b5fd')
  c.fillStyle=gradient
  c.fillRect(0,0,1080,1080)
  c.fillStyle='#fdfcff'
  c.beginPath()
  c.roundRect(68,68,944,944,65)
  c.fill()
  c.textAlign='center'
  const number=(n:number)=>n.toLocaleString(bn?'bn':'en')
  function line(text:string,y:number,size:number,color='#272737'){
    c.fillStyle=color
    c.font='bold '+size+'px "Hind Siliguri", Arial, sans-serif'
    c.fillText(text,540,y,860)
  }
  line('SHEC Strangers',185,60)
  line('💞',345,108)
  line(number(score*100/rounds)+'%',555,192,'#6d28d9')
  line(bn?'পছন্দের মিল':'Compatibility',637,60)
  line(bn?number(rounds)+'টি প্রশ্নের মধ্যে '+number(score)+'টিতে মিলেছে!':'We matched '+score+' out of '+rounds+' answers!',718,43)
  line(bn?'আমাদের স্কোর ছাড়িয়ে যেতে পারবে?':'Can you beat our score?',824,44,'#6d28d9')
  line('shecstrangers.online',950,46)
  return new Promise<File>((resolve,reject)=>canvas.toBlob(blob=>blob?
    resolve(new File([blob],'SHEC Strangers-match.png',{type:'image/png'})):reject()))
}

export function MatchCard({score,bn,close}:{score:number;bn:boolean;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  const [image,setImage]=useState<{file:File;url:string}>()
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    ref.current?.showModal()
    let active=true
    document.fonts.ready.then(()=>draw(score,bn)).then(file=>{
      const reader=new FileReader()
      reader.onload=()=>{if(active)setImage({file,url:String(reader.result)})}
      reader.readAsDataURL(file)
    }).catch(()=>setNotice(bn?'ছবি তৈরি করা যায়নি।':'Could not create image.'))
    return ()=>{active=false}
  },[score,bn])
  async function share(){
    if(!image)return
    const files=[image.file]
    try{
      if(navigator.canShare?.({files}))return await navigator.share({files})
      await navigator.clipboard.write([new ClipboardItem({'image/png':image.file})])
      setNotice(bn?'ছবি কপি হয়েছে। এখন পেস্ট করুন।':'Image copied. Paste it to share.')
    }catch(error){
      if(error instanceof Error&&error.name==='AbortError')return
      setNotice(bn?'ছবি ডাউনলোড করে শেয়ার করুন।':'Download the image to share it.')
    }
  }
  return <dialog ref={ref} aria-label="SHEC Strangers" onClose={close}>
    <div className="flex items-center justify-between"><strong>SHEC Strangers</strong>
      <button className="size-11" aria-label={bn?'বন্ধ করুন':'Close'} onClick={close}><X/></button></div>
    {image&&<>
      <img className="max-h-[48dvh] mx-auto rounded-xl" src={image.url} alt={bn?'খেলার ফলাফল':'Match result'}/>
      <div className="flex flex-wrap gap-2 justify-center mt-4">
        <a className="pill flex gap-1 items-center" href={image.url} download={image.file.name}><Download size={17}/>{bn?'ডাউনলোড':'Download'}</a>
        <button className="pill bg-[#ede9fe]" onClick={share}><Share2 size={17}/>{bn?'শেয়ার':'Share'}</button>
      </div>
    </>}
    <p role="status">{notice}</p>
  </dialog>
}

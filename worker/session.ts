const encoder=new TextEncoder()
const encode=(bytes:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
function key(secret:string){
  if(secret.length<43)throw new Error('Invalid signing configuration')
  return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
}
export async function signSession(token:string,subject:string,secret:string){
  const signature=await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(subject+'\n'+token))
  return token+'.'+encode(signature)
}
export async function readSession(cookie:string,subject:string,secret:string,name='__Host-shec'){
  const raw=cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1)
  const m=raw?.match(/^(\d+\.[a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/)
  if(!m)return null
  const bytes=Uint8Array.from(atob(m[2].replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0))
  if(encode(bytes.buffer)!==m[2])return null
  return await crypto.subtle.verify('HMAC',await key(secret),bytes,encoder.encode(subject+'\n'+m[1]))?m[1]:null
}

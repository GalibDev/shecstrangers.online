import {createRemoteJWKSet,jwtVerify} from 'jose'

const google=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
type Identity={clientId:string;subject?:string;email:string|string[]}
export async function verifyGoogle(config:Identity,idToken:string,nonce:string){
  if(!config.clientId || !config.email || !nonce || nonce.length<32)return null
  try {
    const {payload:p}=await jwtVerify(idToken,google,{
      issuer:['https://accounts.google.com','accounts.google.com'],audience:config.clientId,
      algorithms:['RS256'],requiredClaims:['sub','exp','iat','nonce','email','email_verified'],maxTokenAge:'5m'
    })
    if(p.aud!==config.clientId || (p.azp!==undefined && p.azp!==config.clientId) ||
      !p.sub || p.sub.length>255 || (config.subject && p.sub!==config.subject) ||
      p.nonce!==nonce || p.email_verified!==true || typeof p.email!=='string' ||
      !([config.email].flat().map(e=>e.toLowerCase()).includes(p.email.toLowerCase())))return null
    return {sub:p.sub,email:p.email.toLowerCase()}
  }catch{return null}
}

export async function totpCounter(seed:Uint8Array,code:string){
  if(seed.length<20||!/^\d{6}$/.test(code))return null
  const now=Date.now()
  const counter=Math.floor(now/30000)
  const bytes=new ArrayBuffer(8)
  const key=await crypto.subtle.importKey('raw',new Uint8Array(seed),{name:'HMAC',hash:'SHA-1'},false,['sign'])
  // Allow a short submission delay across a 30-second boundary.
  for(let step=counter;step>=Math.floor((now-5000)/30000);step--){
    new DataView(bytes).setBigUint64(0,BigInt(step))
    const mac=new DataView(await crypto.subtle.sign('HMAC',key,bytes))
    const value=(mac.getUint32(mac.getUint8(19)&15)&0x7fffffff)%1000000
    if(value===Number(code))return step
  }
  return null
}

export async function exchange(code:string,verifier:string,nonce:string,redirect:string,
  clientId:string,secret:string,email:string[],send:typeof fetch=fetch){
  const result=await send('https://oauth2.googleapis.com/token',{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),
    body:new URLSearchParams({code,client_id:clientId,client_secret:secret,redirect_uri:redirect,
      grant_type:'authorization_code',code_verifier:verifier})
  })
  // Never follow redirects with the OAuth client secret or authorization code.
  if(result.status!==200)return null
  const data=await result.json<{id_token?:string}>()
  return data.id_token?verifyGoogle({clientId,email},data.id_token,nonce):null
}

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import {admin} from '../worker/security.ts'
import {verifyGoogle,totpCounter} from '../worker/owner.ts'
import {createHmac,randomBytes} from 'node:crypto'

test('admin disabled, isolated owner verifier needs Google identity and a fresh second factor',async t=>{
  const {privateKey,publicKey}=await generateKeyPair('RS256')
  const jwk={...await exportJWK(publicKey),alg:'RS256',kid:'local'}
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs')
    return Response.json({keys:[jwk]})
  })
  const config={clientId:'client',subject:'owner',email:'owner@example.invalid',totpKey:randomBytes(20)}
  const nonce=crypto.randomUUID()
  const sign=fields=>new SignJWT({iss:'https://accounts.google.com',aud:'client',sub:'owner',email:config.email,
    nonce,email_verified:true,exp:Math.floor(Date.now()/1000)+60,...fields})
    .setProtectedHeader({alg:'RS256',kid:'local'}).setIssuedAt().sign(privateKey)
  const id=await sign({})
  const input=Buffer.alloc(8)
  input.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)))
  const hash=createHmac('sha1',config.totpKey).update(input).digest()
  const otp=String((hash.readUInt32BE(hash[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
  assert.deepEqual(await verifyGoogle(config,id,nonce),{sub:'owner',email:config.email})
  for(const fields of [{iss:'other'},{aud:'other'},{exp:1},{sub:'guest'},{nonce:'bad'},{email_verified:false},{email:'other'}])
    assert.equal(await verifyGoogle(config,await sign(fields),nonce),null)
  assert.equal(await totpCounter(config.totpKey,'invalid'),null)
  assert.equal(await totpCounter(config.totpKey,otp),Number(input.readBigUInt64BE()))
  assert.equal(await admin(new Request('https://example.invalid/api/admin/reports'),{}),null)
})

test('built pages use public canonicals, actual localized content, sitemap and crawl directives',async()=>{
  const [robots,map]=await Promise.all(['robots.txt','sitemap.xml'].map(path=>readFile('dist/'+path,'utf8')))
  const titles=new Set()
  for(const slug of ['','guide/'])for(const lang of ['bn','en']){
    const home=lang==='en'?'/en/':'/'
    const path=home+slug
    const html=await readFile('dist'+path+'index.html','utf8')
    const url='https://shecstrangers.online'+path
    titles.add(html.match(/<title>(.+?)<\/title>/)[1])
    const switcher=html.match(/<header[^>]*>.*?(<a [^>]+>)/s)[1].toLowerCase()
    assert(switcher.includes('href="'+(lang==='en'?'/':'/en/')+slug+'"'))
    assert(switcher.includes('hreflang="'+(lang==='en'?'bn':'en')+'"'))
    if(!slug)assert.match(html.match(/<title>(.+?)<\/title>/)[1],/Shyamoli Engineering College|শ্যামলী ইঞ্জিনিয়ারিং কলেজ/)
    assert.equal(html.match(/<h1>/g)?.length,1)
    assert(html.includes('property="og:url" content="'+url+'"'))
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])
    assert.equal(schema['@graph'][1].url,url)
    assert.equal(schema['@graph'][1].inLanguage,lang)
    assert(html.includes('<meta name="robots" content="index,follow">'))
    assert.match(html,/<meta name="description" content="[^"]+">/)
    assert.equal(html.match(/rel="canonical"/g)?.length,1)
    assert(html.includes('<html lang="'+lang+'">'))
    assert(html.includes('rel="canonical" href="https://shecstrangers.online'+path+'"'))
    if(slug)assert(html.includes('href="'+home+'#before-start"'))
    else assert(html.includes('href="'+home+'guide/"'))
    for(const tag of ['bn','en','x-default'])assert(html.includes('hreflang="'+tag+'" href="https://shecstrangers.online/'+(tag==='en'?'en/':'')+slug+'"'))
    assert(map.includes('<loc>https://shecstrangers.online'+path+'</loc>'))
  }
  assert.equal(titles.size,4)
  assert.equal(map.match(/<loc>/g).length,4)
  assert(robots.includes('Disallow: /api/'))
  assert(robots.includes('Disallow: /admin'))
  assert(robots.includes('Sitemap: https://shecstrangers.online/sitemap.xml'))
  assert(!/admin|before-start|chat|session/.test(map))
})

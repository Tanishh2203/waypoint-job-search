import { createPublicKey, verify } from 'node:crypto'

// Checks the signed answer that Google sends back after "Continue with Google".
// https://developers.google.com/identity/openid-connect/openid-connect
const keysUrl='https://www.googleapis.com/oauth2/v3/certs'
let keys=new Map(),goodUntil=0,askedAt=0
async function keyFor(id){
  if(Date.now()<goodUntil&&keys.has(id))return keys.get(id)
  // An answer with an invented key must not make this server ask Google each time.
  if(Date.now()-askedAt<20000&&keys.size)return keys.get(id)
  askedAt=Date.now()
  let response
  try{response=await fetch(keysUrl,{signal:AbortSignal.timeout(10000),redirect:'error'})}catch{}
  if(!response?.ok)throw Error('Google could not be reached. Try again in a minute.')
  const {keys:list}=await response.json()
  keys=new Map(list.filter(key=>key.kty==='RSA').map(key=>[key.kid,createPublicKey({key,format:'jwk'})]))
  const seconds=Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1])||3600
  goodUntil=Date.now()+Math.min(seconds,86400)*1000
  return keys.get(id)
}
export const clientIdOk=value=>/^\d{6,20}-[a-z0-9]{10,60}\.apps\.googleusercontent\.com$/.test(value||'')
const refused=()=>Error('Google sign-in did not work. Try again.')
const decode=part=>{try{return JSON.parse(Buffer.from(part,'base64url'))}catch{throw refused()}}
export async function googlePerson(idToken,clientId){
  const parts=String(idToken||'').split('.')
  if(parts.length!==3||!clientIdOk(clientId))throw refused()
  const head=decode(parts[0]),claims=decode(parts[1])
  if(head?.alg!=='RS256'||typeof head.kid!=='string')throw refused()
  const key=await keyFor(head.kid)
  if(!key||!verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),key,Buffer.from(parts[2],'base64url')))throw refused()
  const seconds=Date.now()/1000
  if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==clientId||!(claims.exp>seconds)||!(claims.iat<seconds+300)||typeof claims.sub!=='string'||!claims.sub)throw refused()
  return {id:claims.sub,email:String(claims.email||''),verified:claims.email_verified===true||claims.email_verified==='true',nonce:claims.nonce}
}

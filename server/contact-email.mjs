import { resolveMx, resolve4, resolve6 } from 'node:dns/promises'
import { change, read, now } from './store.mjs'
import { isOwner } from './person.mjs'
import { addressOk } from './comms.mjs'

const key=()=>isOwner()?process.env.HUNTER_API_KEY:''
export const emailEnrichmentReady=()=>Boolean(key())
const contact=id=>{
  const item=read().contacts.find(c=>c.id===id)
  if(!item)throw Error('Contact not found.')
  if(item.optedOut)throw Error('This contact opted out.')
  return item
}
async function hunter(path,parameters){
  if(!key())throw Error('Configure HUNTER_API_KEY to use mailbox-level verification or address lookup.')
  const url=new URL('https://api.hunter.io/v2/'+path)
  url.search=new URLSearchParams({...parameters,api_key:key()})
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(23000)})
  if(response.status===202)return {status:'pending'}
  if(!response.ok)throw Error('Hunter returned HTTP '+response.status+' for this contact request.')
  return (await response.json()).data || {}
}
export async function verifyContact(id,mailbox=false){
  const current=contact(id)
  if(!addressOk(current.email))throw Error('Add a company email before verifying it.')
  const domain=current.email.split('@').at(-1)
  if(!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(domain))throw Error('Enter a valid public email domain.')
  let result
  if(mailbox){
    const checks=await hunter('email-verifier',{email:current.email})
    result={provider:'Hunter',status:checks.status||'unknown',score:Number.isFinite(checks.score)?checks.score:null,date:now()}
  }else{
    let status='unknown'
    try{
      const mx=await resolveMx(domain)
      status=mx.some(v=>v.exchange&&v.exchange!=='.')?'domain acceptor':mx.length?'does not accept mail':'unknown'
    }catch(error){
      if(error.code==='ENODATA'){
        // SMTP may fall back to A/AAAA records on a domain with no MX record.
        const names=await Promise.allSettled([resolve4(domain),resolve6(domain)])
        status=names.some(x=>x.status==='fulfilled'&&x.value.length)?'domain resolves (no MX)':'domain not found'
      } else if(error.code==='ENOTFOUND')status='domain not found'
    }
    result={provider:'DNS',status,date:now(),domain}
  }
  return change(state=>{
    const currentContact=state.contacts.find(c=>c.id===id)
    if(!currentContact || currentContact.email!==current.email)throw Error('The contact email changed during verification.')
    currentContact.emailCheck=result
    return result
  })
}
export async function discoverAddress(id,domain){
  const item=contact(id)
  const selected=String(domain||'').trim().toLowerCase()
  if(!/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/.test(selected))throw Error('Enter the employer’s public email domain.')
  const data=await hunter('email-finder/found',{domain:selected,full_name:item.name})
  if(!addressOk(data.email) || data.email.split('@').at(-1).toLowerCase()!==selected)return {found:false}
  return {found:true,email:data.email,status:data.verification?.status||'unknown',sources:(data.sources||[]).map(x=>x.uri).filter(x=>/^https:\/\//.test(String(x))).slice(0,3)}
}
export function updateAddress(id,email){
  const normalized=String(email||'').trim().toLowerCase()
  if(!addressOk(normalized))throw Error('Enter a valid work email address.')
  return change(state=>{
    const c=state.contacts.find(x=>x.id===id)
    if(!c || c.optedOut)throw Error('This contact cannot be updated.')
    if(state.contacts.some(other=>other.id!==id && other.email===normalized))throw Error('That email is already in your directory.')
    if(state.sequences.some(seq=>seq.contactId===id && seq.status==='Active'))throw Error('Pause this contact’s active sequences before changing their address.')
    if(normalized!==c.email){c.email=normalized;delete c.emailCheck}
    return c
  })
}

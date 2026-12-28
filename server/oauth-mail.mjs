import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import nodemailer from 'nodemailer'
import { simpleParser } from 'mailparser'

const env=process.env
const configured={
  gmail:{name:'Gmail',id:env.GOOGLE_CLIENT_ID,secret:env.GOOGLE_CLIENT_SECRET,auth:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send'},
  outlook:{name:'Outlook',id:env.MICROSOFT_CLIENT_ID,secret:env.MICROSOFT_CLIENT_SECRET,auth:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scope:'offline_access User.Read Mail.Read Mail.Send'}
}
const callback='http://127.0.0.1:'+(env.PORT || 4317)+'/api/mail/connect/callback'
const flows=new Map()
const file=resolve(env.WAYPOINT_MAIL_FILE || 'data/mail-connection.json')
function load(){
  if(env.WAYPOINT_DB===':memory:')return null
  try{return JSON.parse(readFileSync(file,'utf8'))}catch{return null}
}
function save(record){
  mkdirSync(dirname(file),{recursive:true,mode:0o700})
  const temp=file+'.'+crypto.randomUUID()+'.tmp'
  writeFileSync(temp,JSON.stringify(record),{mode:0o600,flag:'wx'})
  renameSync(temp,file)
}
export function mailProviders(){
  const linked=load()
  return Object.fromEntries(Object.entries(configured).map(([key,p])=>[key,{name:p.name,available:!!(p.id&&p.secret),connected:key===linked?.provider,email:key===linked?.provider?linked.email:''}]))
}
export const connectedMail=()=>Boolean(load()?.refresh_token)
export function startMail(provider) {
  const p=configured[provider]
  if(!p?.id || !p.secret) throw Error('Configure the provider OAuth client in .env.')
  for(const [state,value] of flows) if(value.expires<Date.now()) flows.delete(state)
  const state=randomBytes(24).toString('base64url')
  const verifier=randomBytes(42).toString('base64url')
  flows.set(state,{provider,verifier,expires:Date.now()+600000})
  const params=new URLSearchParams({client_id:p.id,redirect_uri:callback,response_type:'code',scope:p.scope,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',...(provider==='gmail'?{access_type:'offline',prompt:'consent'}:{prompt:'select_account'})})
  return p.auth+'?'+params
}
async function exchange(provider,body) {
  const p=configured[provider]
  const res=await fetch(p.token,{method:'POST',body:new URLSearchParams({client_id:p.id,client_secret:p.secret,...body}),signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error(p.name+' could not authorize the mailbox. Check the OAuth client and redirect URI.')
  return res.json()
}
async function get(provider,path,access,init={}) {
  const base=provider==='gmail'?'https://gmail.googleapis.com/gmail/v1/users/me':'https://graph.microsoft.com/v1.0/me'
  const res=await fetch(base+path,{...init,headers:{Authorization:'Bearer '+access,...init.headers},signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error(configured[provider].name+' mailbox request returned HTTP '+res.status+'.')
  return res
}
export async function finishMail(state,code) {
  const f=flows.get(state)
  flows.delete(state)
  if(!f || f.expires<Date.now() || !code)throw Error('The mailbox authorization expired or was cancelled.')
  const tokens=await exchange(f.provider,{grant_type:'authorization_code',code,redirect_uri:callback,code_verifier:f.verifier})
  if(!tokens.refresh_token)throw Error('The provider did not grant offline mailbox access.')
  const path=f.provider==='gmail'?'/profile':'?$select=mail,userPrincipalName'
  const profile=await (await get(f.provider,path,tokens.access_token)).json()
  const email=profile.emailAddress || profile.mail || profile.userPrincipalName
  if(!email)throw Error('The provider did not return a sending email address.')
  save({...tokens,provider:f.provider,email,expires:Date.now()+Number(tokens.expires_in || 3600)*1000})
}
export async function disconnectMail(){
  const record=load()
  if(!record)return
  unlinkSync(file)
  if(record.provider==='gmail') await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:record.refresh_token}),signal:AbortSignal.timeout(7500)}).catch(()=>{})
}
let renewal
async function token(){
  const record=load()
  if(!record)throw Error('Connect a Gmail or Outlook mailbox first.')
  if(record.expires>Date.now()+90000)return record
  if(!renewal)renewal=(async()=>{
    const tokens=await exchange(record.provider,{grant_type:'refresh_token',refresh_token:record.refresh_token})
    const latest=load()
    if(latest?.refresh_token!==record.refresh_token)throw Error('The mailbox connection changed.')
    const updated={...record,...tokens,expires:Date.now()+Number(tokens.expires_in || 3600)*1000}
    save(updated)
    return updated
  })().finally(()=>{renewal=undefined})
  return renewal
}
const mime=nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows'})
export async function sendOAuthMail({to,subject,text,inReplyTo}){
  const {provider,access_token,email}=await token()
  const rendered=await mime.sendMail({from:email,to,subject,text,...(inReplyTo?{inReplyTo,references:[inReplyTo]}:{})})
  await get(provider,provider==='gmail'?'/messages/send':'/sendMail',access_token,provider==='gmail'
    ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:rendered.message.toString('base64url')})}
    : {method:'POST',headers:{'Content-Type':'text/plain'},body:rendered.message.toString('base64')})
  return {accepted:[to],messageId:rendered.messageId}
}
export async function listOAuthMail(known) {
  const {provider,access_token}=await token()
  const path=provider==='gmail'?'/messages?maxResults=35&labelIds='+encodeURIComponent(env.GMAIL_LABEL_ID || 'INBOX'):'/mailFolders/inbox/messages?$top=35&$select=id,receivedDateTime&$orderby=receivedDateTime%20desc'
  const response=await (await get(provider,path,access_token)).json()
  const entries=(response.messages || response.value || []).filter(entry=>!known.has(provider+':'+entry.id)).reverse()
  const output=[]
  for(const entry of entries){
    const id=encodeURIComponent(entry.id)
    const raw=await get(provider,'/messages/'+id+(provider==='gmail'?'?format=raw':'/$value'),access_token)
    const message=await simpleParser(provider==='gmail'?Buffer.from((await raw.json()).raw,'base64url'):Buffer.from(await raw.arrayBuffer()),{skipTextToHtml:true})
    output.push({providerId:provider+':'+entry.id,from:message.from?.value?.[0]?.address || 'Unknown sender',subject:message.subject||'(No subject)',body:message.text||'',html:message.html||'',messageId:message.messageId,inReplyTo:message.inReplyTo,references:typeof message.references==='string'?[message.references]:message.references,date:message.date?.toISOString()})
  }
  return output
}

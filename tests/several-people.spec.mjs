// Several people on one online Waypoint: the real engine, with a stand-in for
// Google and for the job boards. Nobody may see or change what is not theirs.
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const site='https://waypoint.example.test',engineAddress='https://engine.example.test',accessKey='c'.repeat(64)
const clientId='123456789012-abcdefghijklmnopqrstuvwxyz012345.apps.googleusercontent.com'
const google=generateKeyPairSync('rsa',{modulusLength:2048})
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
function idToken(claims){
  const seconds=Math.floor(Date.now()/1000)
  const text=part({alg:'RS256',kid:'test',typ:'JWT'})+'.'+part({iss:'https://accounts.google.com',aud:clientId,email_verified:true,iat:seconds,exp:seconds+3600,...claims})
  return text+'.'+sign('RSA-SHA256',Buffer.from(text),google.privateKey).toString('base64url')
}
let child,port,folder,ownerToken
async function start(extra={}){
  const reservation=createServer().listen(0,'127.0.0.1')
  await new Promise(resolve=>reservation.once('listening',resolve))
  port=reservation.address().port
  await new Promise(resolve=>reservation.close(resolve))
  child=spawn(process.execPath,['--import','./tests/fixtures/google-keys.mjs','server/index.mjs'],{stdio:'inherit',env:{...process.env,PORT:String(port),WAYPOINT_DB:join(folder,'waypoint.sqlite'),WAYPOINT_CLOUD:'1',WAYPOINT_CLOUD_ACCESS_KEY:accessKey,
    WAYPOINT_FRONTEND_ORIGIN:site,WAYPOINT_CLOUD_ORIGIN:engineAddress,WAYPOINT_BACKGROUND_TASKS:'0',WAYPOINT_HOURLY_LISTS:'0',WAYPOINT_BOARD_MODE:'waypoint',WAYPOINT_MOST_PEOPLE:'4',
    // The owner's own keys. Nobody else may use them.
    SMTP_HOST:'127.0.0.1',SMTP_USER:'owner@example.test',SMTP_PASSWORD:'x',HUNTER_API_KEY:'x',BRAVE_SEARCH_API_KEY:'x',GREENHOUSE_BOARD:'x',GREENHOUSE_BOARD_KEY:'x',
    FIXTURE_CALLS:join(folder,'calls.txt'),FIXTURE_GOOGLE_KEY:JSON.stringify({...google.publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'}),...extra}})
  await expect.poll(()=>fetch('http://127.0.0.1:'+port+'/api/health').then(reply=>reply.status,()=>0),{timeout:20000}).toBe(200)
}
const stop=()=>new Promise(resolve=>{child.once('exit',resolve);child.kill('SIGTERM')})
const call=(path,{method=undefined,body,token,origin=site}={})=>fetch('http://127.0.0.1:'+port+'/api'+path,{method:method||(body?'POST':'GET'),headers:{Origin:origin,...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)})
const json=async(path,options)=>(await call(path,options)).json()
const workspace=token=>json('/workspace',{token})
async function signIn(sub,email=sub+'@example.test'){
  const {nonce}=await json('/cloud/google')
  return call('/cloud/google',{body:{idToken:idToken({sub,email,nonce})}})
}
const enter=async(sub,email)=>(await (await signIn(sub,email)).json()).token
const helper='chrome-extension://'+'a'.repeat(32)
test.describe.configure({mode:'serial'})
test.beforeAll(async({},info)=>{
  folder=info.outputPath('server');mkdirSync(folder,{recursive:true})
  await start()
  ownerToken=(await json('/cloud/login',{body:{key:accessKey}})).token
  const {nonce}=await json('/cloud/google')
  await json('/cloud/google/link',{token:ownerToken,body:{clientId,idToken:idToken({sub:'owner-1',email:'owner@example.test',nonce})}})
})
test.afterAll(()=>stop())

test('Waypoint is closed until the owner opens it, and the owner stays the owner',async()=>{
  const refused=await signIn('asha')
  expect(refused.status).toBe(400)
  expect((await refused.json()).error).toContain('Waypoint is closed to new people right now')
  expect(await json('/people',{token:ownerToken})).toMatchObject({possible:true,open:false,people:0,most:4})
  expect((await call('/people',{method:'PATCH',token:ownerToken,body:{open:true}})).status).toBe(400)
  expect((await call('/people',{method:'PATCH',token:ownerToken,body:{open:true,contact:'nobody'}})).status).toBe(400)
  expect(await json('/people',{method:'PATCH',token:ownerToken,body:{open:true,contact:'help@example.test'}})).toMatchObject({open:true,contact:'help@example.test'})
  expect(await json('/cloud/google')).toMatchObject({open:true,contact:'help@example.test'})
  // Google sign-in cannot be taken away from under the others.
  expect((await call('/cloud/google/link',{method:'DELETE',token:ownerToken})).status).toBe(400)
  const again=await enter('owner-1','owner@example.test')
  expect(await workspace(again)).toMatchObject({account:{owner:true},google:{email:'owner@example.test'}})
  const {nonce}=await json('/cloud/google')
  expect((await call('/cloud/google',{body:{idToken:idToken({sub:'x',email:'x@example.test',email_verified:false,nonce})}})).status).toBe(400)
})

test('everybody has a workspace of their own that nobody else can reach',async()=>{
  const asha=await enter('asha'),ravi=await enter('ravi')
  const first=await workspace(asha)
  expect(first).toMatchObject({account:{owner:false,email:'asha@example.test'},google:null,profile:{email:'asha@example.test',name:'',title:'',roles:'',demo:true},jobs:[],applications:[]})
  await call('/profile',{method:'PATCH',token:asha,body:{name:'Asha Demo',title:'AI Engineer',roles:'AI Engineer',skills:'Python, RAG',experience:'2',resume:'Asha private resume text',demo:false}})
  await call('/profile',{method:'PATCH',token:ownerToken,body:{name:'The Owner',title:'AI Engineer',roles:'AI Engineer',skills:'Python',experience:'1',resume:'Owner private resume text',demo:false}})
  const job={title:'AI Engineer',company:'Example Ltd',location:'Pune',url:'https://jobs.example.test/1',description:'Python and RAG work for the team in Pune.'}
  for(const token of [asha,ravi])expect((await call('/jobs',{token,body:job})).status).toBe(200)
  // The same job has the same number for everybody, but what you do with it is yours.
  const id=(await workspace(asha)).jobs[0].id
  expect((await workspace(ravi)).jobs[0].id).toBe(id)
  await call('/jobs/'+id+'/save',{token:asha,body:{}})
  const [application]=await json('/applications',{token:asha,body:{jobId:id}})
  const resume=await json('/resumes/tailor',{token:asha,body:{jobId:id}})
  await call('/contacts',{token:asha,body:{name:'Private Contact',company:'Example Ltd',email:'contact@example.test'}})
  expect(application.id&&resume.id).toBeTruthy()
  const others=[await call('/workspace',{token:ravi}),await call('/export',{token:ravi}),await call('/workspace',{token:ownerToken}),await call('/export',{token:ownerToken})]
  for(const reply of others){
    const text=await reply.text()
    for(const secret of ['Asha Demo','Asha private resume','asha@example.test','Private Contact',application.id,resume.id])expect(text).not.toContain(secret)
  }
  expect(await (await call('/export',{token:asha})).text()).not.toContain('Owner private resume')
  // Knowing the number of somebody else's things does not help.
  for(const [path,options] of [['/resumes/'+resume.id+'/pdf',{}],['/resumes/'+resume.id,{method:'PATCH',body:{text:'changed'}}],['/applications/'+application.id,{method:'PATCH',body:{status:'Withdrawn'}}],
    ['/applications/'+application.id+'/questions',{body:{questionId:'x',value:'x'}}]])for(const token of [ravi,ownerToken])expect((await call(path,{...options,token})).status,path).toBe(400)
  expect((await workspace(asha)).applications[0].status).not.toBe('Withdrawn')

  // The uploaded PDF as well.
  const {default:PDFDocument}=await import('pdfkit')
  const bytes=await new Promise(done=>{const pdf=new PDFDocument(),parts=[];pdf.on('data',piece=>parts.push(piece));pdf.on('end',()=>done(Buffer.concat(parts)));pdf.text('Asha Demo\nAI Engineer\nPython and RAG for two years in Pune, 2023 - Present');pdf.end()})
  const uploaded=await call('/profile/resume/pdf',{token:asha,body:{name:'asha.pdf',data:bytes.toString('base64')}})
  expect(uploaded.status,await uploaded.text()).toBe(200)
  expect(Buffer.from(await (await call('/profile/resume/pdf',{token:asha})).arrayBuffer()).equals(bytes)).toBe(true)
  for(const token of [ravi,ownerToken])expect((await call('/profile/resume/pdf',{token})).status).toBe(400)
  // Many at the same time do not mix.
  const mixed=await Promise.all(Array.from({length:60},(_,n)=>[asha,ravi,ownerToken][n%3]).map(async(token,n)=>[n%3,(await workspace(token)).profile.name]))
  for(const [who,name] of mixed)expect(name).toBe(['Asha Demo','','The Owner'][who])
})

test('a sign-in cannot be changed into somebody else’s, and the owner’s tools stay closed',async()=>{
  const ravi=await enter('ravi')
  const [payload,signature]=ravi.split('.'),claims=JSON.parse(Buffer.from(payload,'base64url'))
  const {person,...without}=claims
  for(const changed of [without,{...claims,person:'owner'},{...claims,person:''},{...claims,person:null},{...claims,person:['owner']}])
    expect((await call('/workspace',{token:part(changed)+'.'+signature})).status).toBe(401)
  for(const token of ['',ravi+'x','.',ravi.split('.')[0]])expect((await call('/workspace',{token})).status).toBe(401)
  const before=await (await call('/export',{token:ownerToken})).text()
  for(const [method,path] of [['GET','/people'],['PATCH','/people'],['POST','/cloud/google/link'],['DELETE','/cloud/google/link'],['GET','/cloud/browser/board/naukri'],['POST','/cloud/browser/board/naukri'],['POST','/boards/naukri/connect'],['POST','/boards/naukri/sync'],
    ['GET','/boards/naukri/job'],['GET','/mail/connect/gmail'],['POST','/mail/disconnect'],['POST','/inbox/sync'],['POST','/referrals/search'],['POST','/contacts/x/email/verify'],['POST','/contacts/x/email/lookup'],['POST','/whatsapp/digest'],
    ['POST','/applications/x/submit'],['POST','/applications/x/ashby/submit'],['POST','/applications/x/browser/auto'],['POST','/applications/x/browser/submit'],['POST','/applications/batch/auto'],['GET','/checkout'],['POST','/invites']])
    expect((await call(path,{method,token:ravi,...(method==='GET'?{}:{body:{}})})).status,method+' '+path).toBe(403)
  expect(await (await call('/export',{token:ownerToken})).text()).toBe(before)
  expect((await workspace(ownerToken)).access).toMatchObject({mail:true,greenhouse:true})
  expect((await workspace(ravi)).access).toMatchObject({mail:false,inbox:false,whatsapp:false,greenhouse:false})
  expect((await call('/sources',{token:ravi,body:{type:'Feed',company:'X',slug:'https://example.test/jobs.json'}})).status).toBe(400)
  // A message to the owner reaches the owner.
  await call('/reports',{token:ravi,body:{message:'The page is empty.'}})
  expect((await workspace(ownerToken)).notices[0]).toMatchObject({title:'Message from ravi@example.test',text:'The page is empty.'})
})

test('the Helper of each person brings jobs only to that person',async()=>{
  const asha=await enter('asha'),ravi=await enter('ravi')
  const profile={title:'AI Engineer',roles:'AI Engineer',skills:'Python',experience:'2',demo:false}
  await call('/profile',{method:'PATCH',token:ravi,body:{...profile,name:'Ravi Demo'}})
  const send=(login,company='',url='https://www.naukri.com/ai-engineer-jobs?k=AI+Engineer&jobAge=1')=>call('/chrome/import',{origin:helper,body:{url,...login,snapshot:{scripts:[],
    links:company?[{url:'https://www.naukri.com/job-listings-ai-engineer-'+company+'-pune-1-to-3-years-010126000001',title:'AI Engineer',company,location:'Pune',date:new Date().toISOString()}]:[]}}})
  const codes={}
  for(const [name,token] of Object.entries({asha,ravi,owner:ownerToken}))codes[name]=(await json('/boards/naukri/chrome-code',{token,body:{}})).code
  const tokens={}
  for(const name of Object.keys(codes)){
    const reply=await send({code:codes[name]},name+'co'),answer=await reply.json()
    expect(reply.status,JSON.stringify(answer)).toBe(200)
    tokens[name]=answer.token
    expect(tokens[name]).toMatch(/^[0-9a-f]{48}$/)
  }
  const companies=async token=>JSON.stringify((await workspace(token)).jobs.map(job=>job.company))
  for(const [name,token] of Object.entries({asha,ravi,owner:ownerToken}))for(const other of ['asha','ravi','owner']){
    const list=expect(await companies(token),name+' and '+other)
    other===name?list.toContain(other+'co'):list.not.toContain(other+'co')
  }
  // Codes work once, a token only for its own board, and an invented one not at all.
  expect((await send({code:codes.asha})).status).toBe(400)
  expect((await send({token:'0'.repeat(48)})).status).toBe(400)
  expect((await send({token:tokens.asha},'','https://www.foundit.in/search/ai-jobs')).status).toBe(400)
  // Disconnecting is also only for yourself.
  expect((await call('/chrome/disconnect',{origin:helper,body:{board:'naukri',token:tokens.ravi}})).status).toBe(200)
  const status=async token=>(await workspace(token)).boards.find(board=>board.id==='naukri').status
  expect(await status(ravi)).not.toBe('connected')
  expect(await status(asha)).toBe('connected')
  expect(await status(ownerToken)).toBe('connected')
  expect((await send({token:tokens.ravi})).status).toBe(400)
  expect((await send({token:tokens.asha},'secondco')).status).toBe(200)
})

test('boards are read once for everybody, and only for people with a profile',async()=>{
  const calls=()=>readFileSync(join(folder,'calls.txt'),'utf8').trim().split('\n')
  const mina=await enter('mina')
  const nothing=await json('/refresh',{token:mina,body:{}})
  expect(nothing.results).toEqual([])
  await call('/profile',{method:'PATCH',token:mina,body:{name:'Mina Demo',title:'Digital Marketing Manager',roles:'Digital Marketing Manager',skills:'SEO, Google Ads',experience:'3',locations:'Pune',demo:false}})
  const asha=await enter('asha')
  await Promise.all([json('/refresh',{token:asha,body:{}}),json('/refresh',{token:mina,body:{}})])
  const titles=async token=>(await workspace(token)).jobs.map(job=>job.title)
  await expect.poll(()=>titles(mina),{timeout:30000}).toContain('Digital Marketing Manager')
  await expect.poll(()=>titles(asha),{timeout:30000}).toContain('Generative AI Engineer')
  expect(await titles(mina)).not.toContain('Generative AI Engineer')
  expect(await titles(asha)).not.toContain('Digital Marketing Manager')
  const lists=calls().filter(url=>/boards-api\.greenhouse\.io\/v1\/boards\/[^/]+\/jobs(\?|$)/.test(url))
  expect(lists.length).toBeGreaterThan(0)
  expect(new Set(lists).size).toBe(lists.length)
})

test('a job title is enough to get jobs, without a resume or a name',async()=>{
  const lena=await enter('lena')
  await call('/profile',{method:'PATCH',token:lena,body:{roles:'Digital Marketing Manager'}})
  expect((await workspace(lena)).profile).toMatchObject({demo:false,name:'',roles:'Digital Marketing Manager'})
  await call('/refresh',{token:lena,body:{}})
  const titles=(await workspace(lena)).jobs.map(job=>job.title)
  expect(titles).toContain('Digital Marketing Manager')
  expect(titles).not.toContain('Generative AI Engineer')
  expect((await call('/account',{method:'DELETE',token:lena,body:{confirm:'delete'}})).status).toBe(200)
})

test('there is a limit on people, and one person cannot block the others',async()=>{
  expect(await json('/people',{token:ownerToken})).toMatchObject({people:3,active:3})
  expect((await signIn('fourth')).status).toBe(200)
  const full=await signIn('fifth')
  expect(full.status).toBe(400)
  expect((await full.json()).error).toContain('full right now')
  // Those who are in stay in, also when the owner closes the door.
  await json('/people',{method:'PATCH',token:ownerToken,body:{open:false}})
  const ravi=await enter('ravi')
  expect((await workspace(ravi)).profile.name).toBe('Ravi Demo')
  expect((await signIn('sixth')).status).toBe(400)
  const replies=[]
  for(let round=0;round<7;round++)replies.push(...await Promise.all(Array.from({length:50},()=>call('/workspace?since=x',{token:ravi}).then(async reply=>{await reply.arrayBuffer();return reply.status}))))
  expect(replies).toContain(429)
  expect((await call('/workspace',{token:ownerToken})).status).toBe(200)
})

test('a deleted account is gone, and everything survives a restart',async()=>{
  const asha=await enter('asha'),mina=await enter('mina')
  await stop();await start()
  // Sign-ins hold, and the same account still opens the same workspace.
  expect((await workspace(asha)).profile.name).toBe('Asha Demo')
  expect((await workspace(await enter('mina'))).profile.name).toBe('Mina Demo')
  expect((await call('/account',{method:'DELETE',token:asha,body:{}})).status).toBe(400)
  expect((await call('/account',{method:'DELETE',token:ownerToken,body:{confirm:'delete'}})).status).toBe(400)
  expect(await json('/account',{method:'DELETE',token:asha,body:{confirm:'delete'}})).toEqual({deleted:true})
  expect((await call('/workspace',{token:asha})).status).toBe(401)
  expect((await call('/profile',{method:'PATCH',token:asha,body:{name:'Back'}})).status).toBe(401)
  expect((await workspace(ownerToken)).profile.name).toBe('The Owner')
  expect((await workspace(mina)).profile.name).toBe('Mina Demo')
  await stop()
  for(const name of readdirSync(folder).filter(name=>name.startsWith('waypoint.sqlite'))){
    const bytes=readFileSync(join(folder,name))
    for(const secret of ['Asha Demo','asha@example.test','Asha private resume'])expect(bytes.includes(secret),name+' '+secret).toBe(false)
  }
  // The daily copy can be opened, and has the owner's workspace.
  const [copy]=readdirSync(join(folder,'backups'))
  expect(copy).toMatch(/^waypoint-\d{4}-\d\d-\d\d\.sqlite$/)
  expect(new DatabaseSync(join(folder,'backups',copy),{readOnly:true}).prepare('SELECT count(*) AS n FROM workspace').get().n).toBe(1)
  await start()
})

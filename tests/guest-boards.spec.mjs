// Somebody new, from the Google sign-in to a sent application: the built
// website, the real engine and the Helper from its own download. Only Google
// and the job boards are stand-ins.
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { extname, join } from 'node:path'
import { engineHost, engineOrigin } from './engine-host.mjs'
import { executablePath, openWithoutHelper } from './extension-browser.mjs'
import { buildSite } from './fixtures/build-site.mjs'

const siteHost='waypoint-tanish.vercel.app',site='https://'+siteHost,accessKey='d'.repeat(64)
const clientId='123456789012-abcdefghijklmnopqrstuvwxyz012345.apps.googleusercontent.com'
const google=generateKeyPairSync('rsa',{modulusLength:2048})
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
function idToken(claims){
  const seconds=Math.floor(Date.now()/1000)
  const text=part({alg:'RS256',kid:'test',typ:'JWT'})+'.'+part({iss:'https://accounts.google.com',aud:clientId,email_verified:true,iat:seconds,exp:seconds+3600,...claims})
  return text+'.'+sign('RSA-SHA256',Buffer.from(text),google.privateKey).toString('base64url')
}
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.zip':'application/zip'}
const role='Digital Marketing Manager',company=name=>'Example '+name
const boards={
  naukri:{name:'Naukri',job:'/job-listings-digital-marketing-manager-example-pune-2-to-5-years-121226000911'},
  foundit:{name:'Foundit',job:'/job/digital-marketing-manager-example-44900298'},
  instahyre:{name:'Instahyre',job:'/job-12345-digital-marketing-manager/'},
  hirist:{name:'Hirist',job:'/j/digital-marketing-manager-1555555'},
  iimjobs:{name:'IIM Jobs',job:'/j/digital-marketing-manager-1777700'}
}
let child,port,folder,person,visited=[],applied=0
const call=(path,{method,body,token}={})=>fetch('http://127.0.0.1:'+port+'/api'+path,{method:method||(body?'POST':'GET'),headers:{Origin:site,...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)}).then(reply=>reply.json())
test.beforeAll(async({},info)=>{
  folder=info.outputPath('site')
  await buildSite(folder,engineOrigin)
  const reservation=createServer().listen(0,'127.0.0.1')
  await new Promise(resolve=>reservation.once('listening',resolve))
  port=reservation.address().port
  await new Promise(resolve=>reservation.close(resolve))
  child=spawn(process.execPath,['--import','./tests/fixtures/google-keys.mjs','server/index.mjs'],{stdio:'inherit',env:{...process.env,PORT:String(port),WAYPOINT_DB:':memory:',WAYPOINT_BOARD_MODE:'waypoint',WAYPOINT_CLOUD:'1',WAYPOINT_CLOUD_ACCESS_KEY:accessKey,
    WAYPOINT_FRONTEND_ORIGIN:site,WAYPOINT_CLOUD_ORIGIN:engineOrigin,WAYPOINT_BACKGROUND_TASKS:'0',WAYPOINT_HOURLY_LISTS:'0',WAYPOINT_BROWSER_ENABLED:'0',
    FIXTURE_GOOGLE_KEY:JSON.stringify({...google.publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'})}})
  await expect.poll(()=>fetch('http://127.0.0.1:'+port+'/api/health').then(reply=>reply.status,()=>0),{timeout:20000}).toBe(200)
})
test.afterAll(()=>{child?.kill('SIGTERM')})

function boardPage(id,{pathname,searchParams}){
  const {name,job}=boards[id]
  if(pathname==='/favicon.ico')return
  if(pathname==='/note'){applied++;return 'ok'}
  // Hirist's posting takes the application and announces it on the page.
  if(pathname===job)return `<title>${role} - ${company(name)}</title><div><div><h1>${role}</h1><p>${company(name)}</p></div><div>${applied?'<button disabled>Applied</button>':'<button id="apply">Apply</button>'}</div></div><h2>Job Description</h2><p>SEO and Google Ads.</p>
    <script>document.querySelector('#apply')?.addEventListener('click',()=>requestAnimationFrame(async()=>{await fetch('/note');history.pushState({},'','/job/applied?jobId='+location.pathname.match(/\\d+$/)[0]);document.body.innerHTML='<p>Your application has been submitted successfully!</p>'}))</script>`
  // Nobody is signed in to the lists of sent applications, so they end quickly.
  if(pathname==='/login')return '<h1>Sign in</h1>'
  if(/historypage|dashboard|applied/.test(pathname)||searchParams.get('status')==='1')return {status:302,headers:{Location:'/login'}}
  visited.push(id+pathname)
  if(id==='hirist'||id==='iimjobs')return `<main><h1>Jobs</h1><a href="${job}">${company(name)} - ${role}<br>2 - 5 yrs<br>Pune<br>Posted today<br>SEO, Google Ads</a></main>`
  if(id==='foundit')return `<main><h1>Jobs</h1><div><div><a href="${job}"><h3>${role}</h3></a><a href="/search/example-jobs">${company(name)}</a></div><p>2-5 years</p><p class="location">Pune</p><p>Posted 2 hours ago</p><p class="skills">SEO, Google Ads</p></div></main>`
  if(id==='instahyre')return `<main><h1>Jobs</h1><div><div id="employer-profile-opportunity"><h2>${company(name)} - ${role}</h2><p class="location">Pune</p><p>2-5 years</p><p>Posted today</p></div><ul id="job-skills-12345"><li>SEO</li><li>Google Ads</li></ul></div></main>`
  return `<main><h1>Jobs</h1><article class="jobTuple"><a href="${job}">${role}</a><div class="companyInfo"><button class="subTitle">${company(name)}</button></div><span class="locWdth">Pune</span><span class="expwdth">2-5 Yrs</span><p class="job-desc">SEO and Google Ads.</p><span class="job-post-day">Today</span></article></main>`
}
async function answer(url,body,request){
  if(url.hostname===siteHost){
    const file=join(folder,url.pathname),found=extname(url.pathname)&&existsSync(file)?file:join(folder,'index.html')
    const policy=JSON.parse(readFileSync('deploy/vercel.json','utf8')).headers[0].headers.find(header=>header.key==='Content-Security-Policy').value.replace('http://127.0.0.1:4317',engineOrigin)
    return {headers:{'Content-Type':types[extname(found)]||'application/octet-stream','Content-Security-Policy':policy},body:readFileSync(found)}
  }
  if(url.hostname===engineHost){
    const {host:_host,connection:_connection,'content-length':_length,'accept-encoding':_encoding,...headers}=request.headers
    const reply=await fetch('http://127.0.0.1:'+port+url.pathname+url.search,{method:request.method,headers,body:body||undefined})
    const {'content-encoding':_packed,'content-length':_size,'transfer-encoding':_chunks,connection:_kept,...sent}=Object.fromEntries(reply.headers)
    return {status:reply.status,headers:sent,body:Buffer.from(await reply.arrayBuffer())}
  }
  if(url.hostname==='accounts.google.com'){
    const {nonce,state,redirect_uri}=Object.fromEntries(url.searchParams)
    return '<script>location.replace('+JSON.stringify(redirect_uri+'#'+new URLSearchParams({state,id_token:idToken({nonce,...person}),authuser:'0'}))+')</script>'
  }
  const id=Object.keys(boards).find(id=>url.hostname==='www.'+(id==='foundit'?'foundit.in':id+'.com'))
  return id&&boardPage(id,url)
}
const workspace=token=>call('/workspace',{token})
const session=page=>page.evaluate(()=>localStorage.getItem('waypoint-cloud-access'))

test('somebody new downloads the Helper, connects the same boards as the owner and applies',async()=>{
  test.skip(!executablePath,'Install Chromium with: npx playwright install chromium')
  test.setTimeout(120000)
  const {token:owner}=await call('/cloud/login',{body:{key:accessKey}})
  const {nonce}=await call('/cloud/google')
  await call('/cloud/google/link',{token:owner,body:{clientId,idToken:idToken({sub:'owner-1',email:'owner@example.test',nonce})}})
  await call('/people',{method:'PATCH',token:owner,body:{open:true,contact:'help@example.test'}})
  const {context,close,add}=await openWithoutHelper(answer)
  try{
    const page=context.pages()[0]||await context.newPage(),problems=[]
    page.on('pageerror',error=>problems.push(error.message))
    const enter=async who=>{person=who;await page.goto(site+'/signin');await page.getByRole('button',{name:'Continue with Google'}).click()}
    await enter({sub:'mina-1',email:'mina@example.test'})

    // The first page already leads to the download, and Boards shows every board.
    await page.getByRole('button',{name:'Get Waypoint Helper'}).click()
    const accounts=page.getByRole('group',{name:'Job board accounts'}),card=name=>accounts.getByRole('article',{name,exact:true})
    const connect=name=>card(name).getByRole('button',{name:'Connect '+name+' in this Chrome profile'})
    for(const {name} of Object.values(boards)){
      await expect(connect(name)).toBeVisible()
      await expect(page.getByRole('button',{name:name+', off',exact:true})).toBeVisible()
    }
    await expect(page.getByRole('region',{name:'Remote and freelance boards'}).getByRole('article')).toHaveCount(6)
    await connect('Naukri').click()
    await expect(page.getByRole('dialog').getByRole('link',{name:/^Download Helper/})).toBeVisible()
    await page.keyboard.press('Escape')
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('region',{name:'Waypoint Helper',exact:true}).getByRole('link',{name:/^Download Helper/}).click()])
    expect(download.suggestedFilename()).toMatch(/^waypoint-helper-v[\d.]+\.zip$/)

    // The open page notices the Helper without a reload.
    await add(await download.path())
    await expect(page.getByText(/^Waypoint Helper [\d.]+ is working$/)).toBeVisible({timeout:20000})
    // Boards are searched for the jobs in the profile, so that comes first.
    await connect('Naukri').click()
    await expect(page.getByRole('dialog',{name:'First, say which jobs you want'})).toBeVisible()
    const mina=await session(page)
    await call('/profile',{method:'PATCH',token:mina,body:{name:'Mina Demo',email:'mina@example.test',phone:'9000000000',title:role,roles:role,skills:'SEO, Google Ads',experience:'3',locations:'Pune',notice:'30 days',resume:'SEO and Google Ads for three products.',demo:false}})

    for(const [id,{name}] of Object.entries(boards)){
      await page.goto(site+'/connect')
      await connect(name).click()
      await page.waitForURL(url=>url.hostname.includes(id))
      await expect.poll(async()=>(await workspace(mina)).boards.find(board=>board.id===id).status,{timeout:20000}).toBe('connected')
    }
    // Nobody who looks for marketing work lands on a page with AI jobs.
    expect(visited).toEqual(expect.arrayContaining(['hirist/k/digital-marketing-manager-jobs','foundit/search/digital-marketing-manager-jobs']))
    expect(visited.join(' ')).not.toContain('ai-ml')
    await page.goto(site+'/connect')
    await expect(page.getByText('5 of 5 connected.')).toBeVisible()
    await card('Naukri').getByRole('button',{name:'Sync Naukri now'}).click()
    await expect(page.getByText(/^Checked \d pages?\. Found 1 listings?/)).toBeVisible({timeout:45000})
    const mine=(await workspace(mina)).jobs.filter(job=>job.title===role)
    expect(mine.map(job=>job.source).sort()).toEqual(Object.values(boards).map(board=>board.name).sort())

    // Applying works like for the owner, and the board's answer is the proof.
    await page.goto(site+'/jobs?job='+mine.find(job=>job.source==='Hirist').id)
    await page.getByRole('button',{name:/^Apply for me/}).first().click()
    await expect.poll(async()=>(await workspace(mina)).applications.map(app=>app.status),{timeout:60000}).toEqual(['Submitted'])
    expect(applied).toBe(1)

    // The owner's workspace has nothing of this, also in the same Chrome.
    const before=await workspace(owner)
    expect(before.boards.map(board=>board.status)).toEqual(Array(5).fill('disconnected'))
    expect(JSON.stringify([before.jobs,before.applications])).not.toContain('Example Hirist')
    await page.getByRole('button',{name:'Your menu'}).click()
    await expect(page.getByRole('link',{name:'Waypoint Helper'})).toBeVisible()
    await page.getByRole('group',{name:'Your menu'}).getByRole('button',{name:'Sign out'}).click()
    await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible()
    await enter({sub:'owner-1',email:'owner@example.test'})
    await expect(page.getByRole('button',{name:'More'})).toBeVisible()
    await page.goto(site+'/connect')
    await expect(page.getByText('0 of 5 connected.')).toBeVisible()
    await connect('Hirist').click()
    const move=page.getByRole('dialog',{name:'Move Hirist to this account?'})
    await move.getByRole('button',{name:'Move it here'}).click()
    await page.waitForURL(url=>url.hostname.includes('hirist'))
    await expect.poll(async()=>(await workspace(owner)).boards.find(board=>board.id==='hirist').status,{timeout:20000}).toBe('connected')
    await page.goto(site+'/connect')
    await expect(page.getByText('1 of 5 connected.')).toBeVisible()
    // The other person sees at once that Hirist no longer comes to them.
    await page.evaluate(()=>localStorage.removeItem('waypoint-cloud-access'))
    await enter({sub:'mina-1',email:'mina@example.test'})
    await expect(page.getByRole('button',{name:'Your menu'})).toBeVisible()
    await page.goto(site+'/connect')
    await expect(page.getByText('4 of 5 connected.')).toBeVisible()
    await expect(connect('Hirist')).toBeVisible()
    expect(problems).toEqual([])
  }finally{await close()}
})

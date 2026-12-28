// The real website and the real cloud engine, with a stand-in for Google.
import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { extname, join } from 'node:path'
import { buildSite } from './fixtures/build-site.mjs'

const site='https://waypoint.example.test',engine='https://engine.example.test',accessKey='b'.repeat(64)
const clientId='123456789012-abcdefghijklmnopqrstuvwxyz012345.apps.googleusercontent.com'
const pair=()=>generateKeyPairSync('rsa',{modulusLength:2048})
const google=pair(),stranger=pair()
const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
function idToken(claims,{key=google.privateKey,head={}}={}){
  const seconds=Math.floor(Date.now()/1000)
  const text=part({alg:'RS256',kid:'test',typ:'JWT',...head})+'.'+part({iss:'https://accounts.google.com',aud:clientId,sub:'owner-1',email:'owner@example.test',email_verified:true,iat:seconds,exp:seconds+3600,...claims})
  return text+'.'+sign('RSA-SHA256',Buffer.from(text),key).toString('base64url')
}
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'}
let child,port,folder
test.beforeAll(async({},info)=>{
  folder=info.outputPath('site')
  await buildSite(folder,engine)
  const reservation=createServer().listen(0,'127.0.0.1')
  await new Promise(resolve=>reservation.once('listening',resolve))
  port=reservation.address().port
  await new Promise(resolve=>reservation.close(resolve))
  child=spawn(process.execPath,['--import','./tests/fixtures/google-keys.mjs','server/index.mjs'],{stdio:'inherit',env:{...process.env,PORT:String(port),WAYPOINT_DB:':memory:',WAYPOINT_BOARD_MODE:'waypoint',WAYPOINT_CLOUD:'1',WAYPOINT_CLOUD_ACCESS_KEY:accessKey,
    WAYPOINT_FRONTEND_ORIGIN:site,WAYPOINT_CLOUD_ORIGIN:engine,WAYPOINT_BACKGROUND_TASKS:'0',WAYPOINT_HOURLY_LISTS:'0',WAYPOINT_BROWSER_ENABLED:'0',
    FIXTURE_CALLS:info.outputPath('calls.txt'),FIXTURE_GOOGLE_KEY:JSON.stringify({...google.publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'})}})
  await expect.poll(()=>fetch('http://127.0.0.1:'+port+'/api/health').then(reply=>reply.status,()=>0),{timeout:20000}).toBe(200)
})
test.afterAll(()=>{child?.kill('SIGTERM')})
const call=(path,{method='GET',body,token}={})=>fetch('http://127.0.0.1:'+port+'/api'+path,{method,headers:{Origin:site,...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)})
const nonce=async()=>(await (await call('/cloud/google')).json()).nonce

// Opens the built website, with the security rules that Vercel sends.
async function open(browser,person,asked=[],{boards=false,...options}={}){
  const context=await browser.newContext(options),page=await context.newPage(),problems=[]
  page.on('pageerror',error=>problems.push(error.message))
  page.on('console',message=>{if(/Content Security Policy/i.test(message.text()))problems.push(message.text())})
  const policy=JSON.parse(readFileSync('deploy/vercel.json','utf8')).headers[0].headers.find(header=>header.key==='Content-Security-Policy').value.replace('http://127.0.0.1:4317',engine)
  await context.route(site+'/**',route=>{
    const name=new URL(route.request().url()).pathname,file=join(folder,name)
    const found=extname(name)&&existsSync(file)?file:join(folder,'index.html')
    return route.fulfill({contentType:types[extname(found)]||'application/octet-stream',headers:{'Content-Security-Policy':policy,'Referrer-Policy':'no-referrer'},body:readFileSync(found)})
  })
  await context.route(engine+'/**',async route=>{
    const url=new URL(route.request().url())
    if(url.pathname==='/api/refresh'&&!boards)return route.fulfill({json:{results:[]},headers:{'Access-Control-Allow-Origin':site}})
    return route.fulfill({response:await route.fetch({url:'http://127.0.0.1:'+port+url.pathname+url.search})})
  })
  await context.route('https://accounts.google.com/**',route=>{
    const ask=Object.fromEntries(new URL(route.request().url()).searchParams)
    asked.push(ask)
    const answer=person.error?{error:person.error,state:ask.state}:{state:ask.state,id_token:idToken({nonce:ask.nonce,...person}),authuser:'0'}
    return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(ask.redirect_uri+'#'+new URLSearchParams(answer))+')</script>'})
  })
  return {page,problems}
}

test('you link your Google account once, and only that account opens the workspace',async({browser})=>{
  const person={},asked=[],{page,problems}=await open(browser,person,asked)
  const card=page.locator('.hosted-card'),panel=page.locator('.panel',{has:page.getByRole('heading',{name:'Sign in with Google'})})
  await page.goto(site+'/account')
  await expect(page.getByLabel('Access key')).toBeVisible()
  await expect(page.getByRole('button',{name:'Continue with Google'})).toHaveCount(0)
  await page.getByLabel('Access key').fill(accessKey)
  await page.getByRole('button',{name:'Sign in'}).click()

  await expect(panel.getByText(site+'/',{exact:true})).toBeVisible()
  await panel.getByLabel('Client ID').fill('not a client id')
  await panel.getByRole('button',{name:'Connect my Google account'}).click()
  expect(asked).toHaveLength(0)
  await panel.getByLabel('Client ID').fill(' '+clientId+' ')
  await panel.getByRole('button',{name:'Connect my Google account'}).click()
  await expect(panel.getByText('owner@example.test')).toBeVisible()
  expect(asked[0]).toMatchObject({client_id:clientId,redirect_uri:site+'/',response_type:'id_token',scope:'openid email',prompt:'select_account'})
  expect(page.url()).toBe(site+'/account')

  await page.getByRole('button',{name:'Sign out'}).click()
  await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible()
  await expect(page.getByLabel('Access key')).toHaveCount(0)
  // Another account gets a clear answer and nothing else.
  Object.assign(person,{sub:'someone-else',email:'other@example.test'})
  await page.getByRole('button',{name:'Continue with Google'}).click()
  await expect(card).toContainText('Waypoint is closed to new people right now.')
  Object.assign(person,{error:'access_denied'})
  await page.getByRole('button',{name:'Continue with Google'}).click()
  await expect(card).toContainText('You stopped the Google sign-in.')
  for(const name of Object.keys(person))delete person[name]
  await page.goto(site+'/profile')
  await page.getByRole('button',{name:'Continue with Google'}).click()
  await expect(page.locator('.page-profile')).toBeVisible()
  expect(page.url()).toBe(site+'/profile')

  // The access key stays as a spare on an address of its own.
  await page.goto(site+'/account')
  await expect(panel.getByRole('link',{name:site+'/owner'})).toBeVisible()
  await page.getByRole('button',{name:'Sign out'}).click()
  await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible()
  await expect(card.getByRole('button')).toHaveCount(1)
  await page.goto(site+'/owner')
  await page.getByLabel('Access key').fill(accessKey)
  await page.getByRole('button',{name:'Sign in'}).click()
  await expect(page.locator('.home')).toBeVisible()
  expect(page.url()).toBe(site+'/')
  // The owner has every tool.
  await page.getByRole('navigation').getByRole('button',{name:'More'}).filter({visible:true}).click()
  for(const name of ['Resume studio','Inbox','Referrals','Companies','Workflows','Integrations','Account','Help'])await expect(page.locator('.more-menu').getByRole('link',{name,exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Your menu'})).toHaveCount(0)

  // It also works after Google is turned off.
  await page.goto(site+'/account')
  await panel.getByRole('button',{name:'Turn off'}).click()
  await expect(panel.getByLabel('Client ID')).toBeVisible()
  await page.getByRole('button',{name:'Sign out'}).click()
  await expect(page.getByLabel('Access key')).toBeVisible()
  expect(problems).toEqual([])
  await page.context().close()
})

test('the engine refuses false, old and repeated answers',async({browser})=>{
  const {token}=await (await call('/cloud/login',{method:'POST',body:{key:accessKey}})).json()
  const link=async body=>call('/cloud/google/link',{method:'POST',token,body:{clientId,...body}})
  expect((await call('/cloud/google/link',{method:'POST',body:{clientId,idToken:idToken({nonce:await nonce()})}})).status).toBe(401)
  expect((await call('/cloud/google/link',{method:'DELETE'})).status).toBe(401)
  expect((await call('/cloud/google',{method:'POST',body:{idToken:idToken({nonce:await nonce()})}})).status).toBe(400)
  expect((await link({idToken:idToken({nonce:await nonce(),email_verified:false})})).status).toBe(400)
  expect(await (await link({idToken:idToken({nonce:await nonce()})})).json()).toEqual({email:'owner@example.test'})

  const enter=answer=>call('/cloud/google',{method:'POST',body:{idToken:answer}})
  const good=idToken({nonce:await nonce()}),first=await enter(good)
  expect(first.status).toBe(200)
  const session=(await first.json()).token
  const shown=await (await call('/workspace',{token:session})).json()
  expect(shown.google).toEqual({email:'owner@example.test'})
  expect(JSON.stringify(shown)).not.toContain('owner-1')
  expect(await (await call('/export',{token:session})).text()).not.toContain('owner-1')
  const past=Math.floor(Date.now()/1000)-7200,fresh=await nonce()
  const [head,body]=idToken({nonce:fresh}).split('.')
  const wrong={
    'used before':good,
    'signed by somebody else':idToken({nonce:await nonce()},{key:stranger.privateKey}),
    'for another website':idToken({nonce:await nonce(),aud:clientId.replace('123','999')}),
    'from somebody else':idToken({nonce:await nonce(),iss:'https://accounts.example.test'}),
    'too old':idToken({nonce:await nonce(),iat:past-10,exp:past}),
    'another person':idToken({nonce:await nonce(),sub:'owner-2'}),
    'a number that Waypoint did not give out':idToken({nonce:(Date.now()+60000)+'.'+'a'.repeat(32)+'.'+'b'.repeat(43)}),
    'no number':idToken({}),
    'not signed':part({alg:'none',kid:'test'})+'.'+body+'.',
    'changed':head+'.'+part({...JSON.parse(Buffer.from(body,'base64url')),sub:'owner-1',email:'x@example.test'})+'.'+good.split('.')[2],
    'empty':''
  }
  for(const [name,answer] of Object.entries(wrong)){
    const reply=await enter(answer)
    expect(reply.status,name).toBe(400)
    expect(Object.keys(await reply.json()),name).toEqual(['error'])
  }
  // The number for a sign-in is no session.
  expect((await call('/workspace',{token:await nonce()})).status).toBe(401)

  // An address made by somebody else does nothing, and does not stay visible.
  const {page}=await open(browser,{}),sent=[]
  page.on('request',request=>{if(request.method()==='POST')sent.push(request.url())})
  await page.goto(site+'/#state=guess&id_token='+idToken({nonce:await nonce()}))
  await expect(page.getByRole('link',{name:'Sign in'})).toBeVisible()
  expect(page.url()).toBe(site+'/')
  expect(sent).toEqual([])
  await page.context().close()
})

test('the owner opens Waypoint, and somebody new gets jobs, looks around and leaves',async({browser})=>{
  const {token}=await (await call('/cloud/login',{method:'POST',body:{key:accessKey}})).json()
  await call('/cloud/google/link',{method:'POST',token,body:{clientId,idToken:idToken({nonce:await nonce()})}})
  const owner=await open(browser,{}),others=owner.page.locator('.panel',{has:owner.page.getByRole('heading',{name:'Other people'})})
  await owner.page.goto(site+'/account')
  await expect(owner.page.getByRole('heading',{name:'Welcome back'})).toBeVisible()
  await owner.page.getByRole('button',{name:'Continue with Google'}).click()
  await expect(others.getByText('Closed to new people')).toBeVisible()
  await others.getByLabel('E-mail address for their questions').fill('help@example.test')
  await others.getByRole('button',{name:'Open Waypoint to others'}).click()
  await expect(others.getByText('Open to new people',{exact:true})).toBeVisible()

  const {page,problems}=await open(browser,{sub:'new-1',email:'mina@example.test'},[],{boards:true})
  // Somebody new sees the welcome page, and from there the sign-in page.
  await page.goto(site+'/')
  await page.getByRole('main').getByRole('link',{name:'Get started'}).first().click()
  await expect(page).toHaveURL(site+'/signin')
  await expect(page.locator('.hosted-card').getByRole('heading',{name:'Find jobs that fit you'})).toBeVisible()
  // Google is the only way in.
  await expect(page.locator('.hosted-card').getByRole('button')).toHaveText(['Continue with Google'])
  await expect(page.getByText(/owner|access key/i)).toHaveCount(0)
  await page.getByRole('link',{name:'How your data is handled'}).click()
  await expect(page.getByRole('link',{name:'help@example.test'})).toBeVisible()
  await page.getByRole('link',{name:'Back to Waypoint'}).click()
  await page.getByRole('link',{name:'Sign in'}).click()
  await page.getByRole('button',{name:'Continue with Google'}).click()
  await expect(page.getByRole('heading',{name:'Welcome to Waypoint'})).toBeVisible()
  await expect(page).toHaveURL(site+'/')
  // The welcome page stays open to everybody, and /signin has nothing to ask.
  await page.goto(site+'/welcome')
  await expect(page.getByRole('link',{name:'Sign in'})).toHaveCount(0)
  await page.getByRole('main').getByRole('link',{name:'Open Waypoint'}).first().click()
  await expect(page).toHaveURL(site+'/')
  await page.goto(site+'/signin')
  await expect(page).toHaveURL(site+'/')
  await expect(page.getByRole('heading',{name:'Welcome to Waypoint'})).toBeVisible()
  await page.getByRole('button',{name:'Add your resume'}).click()
  await page.locator('input[type=file]').setInputFiles({name:'mina.txt',mimeType:'text/plain',buffer:Buffer.from('MINA DEMO\nDigital Marketing Manager\nPune, India\nmina@example.test\n\nEXPERIENCE\nMarketing Executive, Example Ltd, Jan 2022 - Present\n- Ran SEO and Google Ads for three products and doubled the visits.\n\nSKILLS\nSEO, Google Ads, Content Writing')})
  await expect(page.getByLabel('Job titles, separated by commas')).toHaveValue('Digital Marketing Manager, Marketing Executive')
  await expect(page.getByLabel('Your skills, separated by commas')).toHaveValue(/SEO/)
  await page.getByRole('button',{name:'Save profile'}).click()
  await expect(page.locator('.home .job-card, .home .listing-card').filter({hasText:'Digital Marketing Manager'}).first()).toBeVisible({timeout:60000})
  await expect(page.locator('.home')).not.toContainText('Generative AI Engineer')

  // Nothing fits very well after this, and Home still shows the closest jobs.
  const session=await page.evaluate(()=>localStorage.getItem('waypoint-cloud-access'))
  expect((await call('/profile',{method:'PATCH',token:session,body:{skills:'Negotiation, Logistics',resume:'Logistics and negotiation.',history:'',experience:'14'}})).status).toBe(200)
  await page.goto(site+'/')
  await expect(page.getByRole('heading',{name:'Jobs for your roles'})).toBeVisible()
  await expect(page.locator('.home')).toContainText(/fits? your roles/)
  await expect(page.locator('.home .listing-card').filter({hasText:'Digital Marketing Manager'}).first()).toBeVisible()

  // The menu has only what somebody needs, and the owner's pages lead Home.
  await expect(page.getByRole('button',{name:'More'})).toHaveCount(0)
  await page.getByRole('button',{name:'Your menu'}).click()
  const menu=page.getByRole('group',{name:'Your menu'})
  await expect(menu).toContainText('mina@example.test')
  expect(await menu.locator('a').evaluateAll(links=>links.map(link=>link.getAttribute('aria-label')))).toEqual(['Waypoint Helper','Tailor your resume','Help','Account'])
  await expect(menu.getByRole('button',{name:'Sign out'})).toBeVisible()
  await menu.getByRole('link',{name:'Tailor your resume'}).click()
  await expect(page.getByLabel('Job',{exact:true})).toContainText('Digital Marketing Manager')
  await expect(page.getByText(/use AI|ask AI/i)).toHaveCount(0)
  await page.getByRole('button',{name:'Tailor my resume'}).click()
  await expect(page.getByLabel('Resume text')).toHaveValue(/EXPERIENCE/)
  await page.getByRole('button',{name:'Check score'}).click()
  await expect(page.getByText('out of 100')).toBeVisible()
  for(const name of ['integrations','inbox','outreach','workflows','invite']){
    await page.goto(site+'/'+name)
    await expect(page.locator('.home .hero')).toBeVisible()
    await expect(page,name).toHaveURL(site+'/')
  }
  for(const name of ['help','connect','applications','jobs','saved','companies','profile']){
    await page.goto(site+'/'+name)
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page.locator('main'),name).not.toContainText(/Integrations|Workflow|Referral|Choose companies|Export/)
  }
  await page.goto(site+'/connect')
  // The same boards as the owner has, and the way to add them.
  await expect(page.getByRole('button',{name:/^Connect .* in this Chrome profile$/})).toHaveCount(5)
  await expect(page.getByRole('link',{name:/Download Helper/})).toBeVisible()
  // A phone cannot add it, and says where to go instead.
  const phone=await open(browser,{sub:'new-1',email:'mina@example.test'},[],{viewport:{width:375,height:812},isMobile:true,hasTouch:true})
  await phone.page.goto(site+'/signin')
  await phone.page.getByRole('button',{name:'Continue with Google'}).click()
  await phone.page.getByRole('button',{name:'Set it up'}).click()
  await expect(phone.page.getByText(/^The Helper needs Chrome on a computer\./)).toBeVisible()
  await expect(phone.page.getByRole('link',{name:/Download Helper/})).toHaveCount(0)
  expect(await phone.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0)
  await phone.page.context().close()
  await page.goto(site+'/account')
  await expect(page.getByText('You sign in with Google as mina@example.test.')).toBeVisible()
  for(const name of ['Other people','Sign in with Google','Invites','Your job list'])await expect(page.getByRole('heading',{name})).toHaveCount(0)
  await expect(page.getByText(/download|export/i)).toHaveCount(0)
  await page.getByRole('button',{name:'Delete my account'}).click()
  await expect(page.getByRole('link',{name:'Download a copy first'})).toBeVisible()
  await page.getByRole('button',{name:'Keep my account'}).click()
  await page.getByRole('button',{name:'Delete my account'}).click()
  await page.getByRole('button',{name:'Delete everything'}).click()
  await expect(page.getByRole('heading',{name:'Find jobs that fit you'})).toBeVisible()
  expect(await page.evaluate(()=>Object.keys(localStorage))).toEqual([])
  expect(problems.concat(owner.problems)).toEqual([])
  expect(await (await call('/people',{token})).json()).toMatchObject({people:0,open:true})
  await page.context().close();await owner.page.context().close()
})

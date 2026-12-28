import { test, expect } from '@playwright/test'
import { chromium } from 'playwright'
import { listingCandidates, readBoardPage } from '../server/board-listings.mjs'

test('Naukri recommendations and search cards retain visible publication and experience',async({page})=>{
  const base='https://www.naukri.com/mnjuser/recommendedjobs'
  await page.route(base,route=>route.fulfill({contentType:'text/html',body:`<main>
    <article class="jobTuple"><div class="jobTupleHeader"><a href="/job-listings-test-ai-engineer-121226000981">AI Engineer</a><div class="companyInfo"><button class="subTitle">Example AI</button></div><ul><li class="experience">1-3 Yrs</li><li class="location">Pune</li><li class="salary">8-12 Lacs PA</li></ul></div><div class="job-description">Develop Python applications</div><div class="type plcHolder">3 Days Ago</div></article>
    <div class="srp-jobtuple-wrapper"><div class="cust-job-tuple"><h2><a href="/job-listings-test-ml-engineer-121226000982">ML Engineer</a></h2><a class="comp-name">Example ML</a><span class="locWdth">Mumbai</span><span class="expwdth">0-2 Yrs</span><span class="job-post-day">Just now</span><span class="job-desc">Build ML systems</span></div></div>
    </main>`}))
  await page.goto(base)
  const rows=listingCandidates(await page.evaluate(readBoardPage),'Naukri',base)
  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({title:'AI Engineer',company:'Example AI',location:'Pune',years:'1-3 Yrs',salary:'8-12 Lacs PA',description:'Develop Python applications',posted:expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)})
  expect(rows[1]).toMatchObject({title:'ML Engineer',company:'Example ML',location:'Mumbai',years:'0-2 Yrs',posted:expect.stringMatching(/T/)})
})

test('Naukri recommendation sync reads every category and restores the selected category',async({page})=>{
  const base='https://www.naukri.com/mnjuser/recommendedjobs'
  await page.route(base,route=>route.fulfill({contentType:'text/html',body:`<main><div role="tablist">
    <button role="tab" aria-selected="true" data-kind="Preferences">Preferences (1)</button>
    <button role="tab" aria-selected="false" data-kind="Handpicked">Handpicked for you (1)</button>
    <button role="tab" aria-selected="false" data-kind="You might like">You might like (1)</button>
    </div><section id="jobs"></section><script>
      const jobs=document.querySelector('#jobs');
      const render=kind=>{jobs.innerHTML='<article class="jobTuple"><a href="/job-listings-'+kind.toLowerCase().replaceAll(' ','-')+'-12122600098'+(['Preferences','Handpicked','You might like'].indexOf(kind)+1)+'">'+kind+' AI Engineer</a><button class="subTitle">Example '+kind+'</button></article>'};
      render('Preferences');
      document.querySelectorAll('[role=tab]').forEach(tab=>tab.addEventListener('click',()=>{document.querySelectorAll('[role=tab]').forEach(item=>item.setAttribute('aria-selected','false'));tab.setAttribute('aria-selected','true');render(tab.dataset.kind)}));
    </script></main>`}))
  await page.goto(base)
  const snapshot=await page.evaluate(readBoardPage)
  const rows=listingCandidates(snapshot,'Naukri',base)
  expect(rows.map(row=>row.title)).toEqual(['Preferences AI Engineer','Handpicked AI Engineer','You might like AI Engineer'])
  expect(await page.locator('[role=tab][aria-selected=true]').textContent()).toContain('Preferences')
})

test('a job board can be linked and synced from its existing Chrome tab',async({request})=>{
  const headers={Origin:'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}
  const page='https://www.naukri.com/mnjuser/recommendedjobs'
  const listing='https://www.naukri.com/job-listings-ai-engineer-example-121226000982'
  const snapshot={links:[{url:listing,title:'AI Engineer',company:'Profile Import Fixture',location:'Pune',date:new Date().toISOString()}],scripts:[]}
  const pair=await request.post('/api/boards/naukri/chrome-code')
  expect(pair.ok()).toBe(true)
  const {code}=await pair.json()
  const invalid=await request.post('/api/chrome/import',{headers,data:{url:'https://www.foundit.in/search/ai-jobs',code,snapshot}})
  expect(invalid.status()).toBe(400)
  const loggedOut=await request.post('/api/chrome/import',{headers,data:{url:page,code,snapshot:{...snapshot,signIn:true}}})
  expect(loggedOut.status()).toBe(400)
  const imported=await request.post('/api/chrome/import',{headers,data:{url:page,code,snapshot}})
  expect(imported.ok(),await imported.text()).toBe(true)
  const first=await imported.json()
  expect(first).toMatchObject({board:'naukri',added:1})
  expect(first.token).toMatch(/^[0-9a-f]{48}$/)
  expect((await request.post('/api/chrome/import',{headers,data:{url:page,code,snapshot}})).status()).toBe(400)
  const workspace=await (await request.get('/api/workspace')).json()
  expect(workspace.boards.find(board=>board.id==='naukri')).toMatchObject({status:'connected',connectionMode:'chrome-profile'})
  expect(workspace.jobs.some(job=>job.url===listing)).toBe(true)
  expect(workspace.chromeProfileTokens).toBeUndefined()
  expect((await request.get('/api/workspace',{headers})).status()).toBe(403)
  const repeated=await request.post('/api/chrome/import',{headers,data:{url:'https://www.naukri.com/ai-engineer-jobs-2?k=AI+Engineer&jobAge=1',token:first.token,snapshot}})
  expect(repeated.ok()).toBe(true)
  expect(await repeated.json()).toMatchObject({added:0,found:1})
  const disconnected=await request.post('/api/chrome/disconnect',{headers,data:{board:'naukri',token:first.token}})
  expect(disconnected.ok(),await disconnected.text()).toBe(true)
  expect(await disconnected.json()).toMatchObject({status:'disconnected',name:'Naukri'})
  const finalWorkspace=await (await request.get('/api/workspace')).json()
  expect(finalWorkspace.boards.find(board=>board.id==='naukri')).toMatchObject({status:'disconnected'})
  expect((await request.post('/api/chrome/import',{headers,data:{url:page,token:first.token,snapshot}})).status()).toBe(400)
})

test('opening one posting does not replace the report of the last board scan',async({request})=>{
  await request.patch('/api/profile',{data:{name:'Ada Example',title:'AI Engineer',roles:'AI Engineer, ML Engineer',skills:'Python'}})
  const headers={Origin:'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'}
  const {code}=await (await request.post('/api/boards/hirist/chrome-code')).json()
  const row=(id,title)=>({url:'https://www.hirist.com/j/example-'+id,title,company:'Scan Report '+id,location:'Pune',date:new Date().toISOString()})
  const send=async data=>{const reply=await request.post('/api/chrome/import',{headers,data});expect(reply.ok(),await reply.text()).toBe(true);return reply.json()}
  const report=async()=>(await (await request.get('/api/workspace')).json()).boards.find(board=>board.id==='hirist').sync
  const {token}=await send({url:'https://www.hirist.com/c/ai-ml-jobs',code,snapshot:{scripts:[],links:[row(1690001,'AI Engineer'),row(1690002,'ML Engineer'),row(1690003,'Data Engineer')]}})
  const scan=await report()
  // The data engineer job does not fit the roles in this profile.
  expect(scan).toMatchObject({found:3,added:2})
  const single=await send({url:'https://www.hirist.com/j/example-1690004',token,snapshot:{links:[],scripts:[],heading:'NLP Engineer',company:'Scan Report 1690004',location:'Pune',date:new Date().toISOString()}})
  expect(single).toMatchObject({added:1,message:'Listing imported.'})
  expect(await report()).toEqual(scan)
  // Nor does a page without listings, or a page the user opened after a search.
  const page=(links,full)=>send({url:'https://www.hirist.com/c/ai-ml-jobs',token,snapshot:{scripts:[],links,...(full?{scan:true}:{})}})
  await page([])
  expect(await report()).toEqual(scan)
  await page([row(1690001,'AI Engineer'),row(1690005,'AI Engineer')],true)
  const search=await report()
  expect(search).toMatchObject({found:2,added:1})
  expect(await page([row(1690006,'AI Engineer')])).toMatchObject({found:1,added:1})
  expect(await report()).toEqual(search)
  // A full search that finds nothing is reported as it is.
  await page([],true)
  expect(await report()).toMatchObject({found:0,added:0})
})

test('checking a separate-window connection never launches Chrome',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const launch=chromium.launchPersistentContext
  const {verifyBoard}=await import('../server/board-connections.mjs')
  let launches=0
  chromium.launchPersistentContext=()=>{launches++;throw Error('Unexpected Chrome launch')}
  try{
    expect((await verifyBoard('foundit')).status).toBe('signing-in')
    expect(launches).toBe(0)
  }finally{
    chromium.launchPersistentContext=launch
  }
})

import { test,expect } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { chromium } from 'playwright'
import { parseJobFeed,jobFeedUrl } from '../server/feed-input.mjs'
import { alertLinks } from '../server/job-alerts.mjs'

const ashby='https://jobs.ashbyhq.com/fixture/7a3d9986-a88a-49f4-b363-8da21b893e30/application'
test('extracts direct links from job alerts and parses authorized feed formats',()=>{
  const html='<a href="https://www.naukri.com.evil.test/job-listings-qa-123456789012">Wrong</a><a href="https://www.naukri.com/job-listings-qa-123456789012?src=mail">QA Engineer</a><a href="https://wexinc.wd5.myworkdayjobs.com/en-US/External/job/Pune/QA_R23218">Workday QA</a>'
  expect(alertLinks(html,'')).toMatchObject([{provider:'Naukri',title:'QA Engineer',url:'https://www.naukri.com/job-listings-qa-123456789012'},{provider:'Workday',title:'Workday QA'}])
  expect(parseJobFeed('{"items":[{"title":"Engineer","url":"https://site.example/jobs/engineer","_company":"Fixture Inc"}]}')).toMatchObject([{title:'Engineer',company:'Fixture Inc'}])
  expect(parseJobFeed('<rss><channel><item><title>Analyst</title><link>https://site.example/job/analyst</link><description><![CDATA[<p>New role</p>]]></description></item></channel></rss>')).toMatchObject([{title:'Analyst',description:'<p>New role</p>'}])
  expect(parseJobFeed('<feed><entry><title>Analyst</title><link rel="alternate" href="https://site.example/job/analyst"/></entry></feed>')[0].url).toBe('https://site.example/job/analyst')
  expect(()=>jobFeedUrl('https://127.0.0.1/feed')).toThrow()
  expect(()=>jobFeedUrl('https://user:secret@site.example/feed')).toThrow()
})

test('WhatsApp signature, sender scoping, queue action and replay guard',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const {acceptedMessages,checkSignature,actionCode,takeWhatsAppCommand}=await import('../server/whatsapp-actions.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {read}=await import('../server/store.mjs')
  const job=importJob({title:'Fixture listing',company:'Fixture',location:'India',url:ashby})
  const payload={object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'authorized'},messages:[{id:'one',from:'919876543210',type:'text',text:{body:'QUEUE anything'}},{id:'two',from:'919999999999',type:'text',text:{body:'QUEUE anything'}}]}}]}]}
  const b=Buffer.from(JSON.stringify(payload))
  const signature='sha256='+createHmac('sha256','local-fixture-secret').update(b).digest('hex')
  expect(checkSignature(b,signature,'local-fixture-secret')).toBe(true)
  expect(checkSignature(Buffer.from('{}'),signature,'local-fixture-secret')).toBe(false)
  expect(acceptedMessages(payload,'+919876543210','authorized')).toHaveLength(1)
  expect(acceptedMessages(payload,'+919876543210','other')).toHaveLength(0)
  const code=actionCode('QUEUE',job.id)
  expect(takeWhatsAppCommand('QUEUE '+code)).toContain('review queue')
  expect(read().applications.find(app=>app.jobId===job.id).status).toBe('Queued')
  expect(takeWhatsAppCommand('QUEUE '+code)).toContain('already been used')
})

test('service requires the same employer form, uses an approval once, and records a receipt',async({browser})=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {queue,prepare}=await import('../server/applications.mjs')
  const {continueApplication,submitApplication}=await import('../server/apply/service.mjs')
  const ctx=await browser.newContext()
  await ctx.route('**/*',route=>route.request().url()===ashby?route.fulfill({contentType:'text/html',body:`<main><h1>Fixture listing</h1>
    <form onsubmit="event.preventDefault();document.querySelector('main').innerHTML='<h1>Application submitted</h1>'">
    <label for="name">Full name</label><input id="name" required><label for="email">Email</label><input type=email id=email required>
    <label for="_systemfield_resume">Resume</label><input type=file required id="_systemfield_resume"><button type=submit>Submit Application</button></form></main>`}):route.abort())
  const launch=chromium.launchPersistentContext
  chromium.launchPersistentContext=async()=>ctx
  try {
    change(state=>{Object.assign(state.profile,{name:'Test Applicant',email:'candidate@example.test',demo:false,resume:'Built accessible product features for 3 test teams.'})})
    // The WhatsApp test can have queued the same synthetic posting. Reuse its canonical record.
    const job=importJob({title:'Fixture listing',company:'Fixture',location:'India',url:ashby,description:'Candidate for Test engineering.'})
    const app=queue(job.id)
    await prepare(app.id,false)
    const reviewed=await continueApplication(app.id)
    expect(reviewed.portal.state).toBe('Ready for approval')
    await ctx.pages()[0].getByLabel('Full name').fill('Changed Person')
    await expect(submitApplication(app.id,reviewed.approval)).rejects.toThrow('changed since review')
    await ctx.pages()[0].getByLabel('Full name').fill('Test Applicant')
    const prepared=await continueApplication(app.id)
    const confirmed=await submitApplication(app.id,prepared.approval)
    expect(confirmed.portal.state).toBe('Submitted')
    const row=read().applications.find(a=>a.id===app.id)
    expect(row.receipt).toBe('Application submitted')
    expect(row.sentResume.text).toContain('3 test teams')
    await expect(submitApplication(app.id,prepared.approval)).rejects.toThrow()
    expect(ctx.pages()[0].url()).toBe(ashby)
  } finally {
    chromium.launchPersistentContext=launch
    await ctx.close()
  }
})

test('authorized Ashby API sends the multipart resume only to the scoped posting',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  process.env.ASHBY_API_KEY='fixture-token'
  process.env.ASHBY_BOARD='fixture'
  const {read}=await import('../server/store.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {queue,prepare}=await import('../server/applications.mjs')
  const {ashbySubmit}=await import('../server/apply/ashby.mjs')
  const url=ashby.replace('7a3d9986','7a3d9987')
  const id=url.split('/')[4]
  const job=importJob({title:'Other fixture listing',company:'Fixture',location:'India',url,description:'Candidate for Test engineering.'})
  const app=queue(job.id)
  await prepare(app.id,false)
  const realFetch=globalThis.fetch
  const called=[]
  globalThis.fetch=async(url,options)=>{
    called.push(url)
    if(url==='https://api.ashbyhq.com/jobPosting.info'){
      expect(JSON.parse(options.body)).toEqual({jobPostingId:id})
      return Response.json({success:true,results:{id,applicationFormDefinition:{fields:[{field:{type:'String',path:'_systemfield_name',title:'Name'},isRequired:true},{field:{type:'File',path:'_systemfield_resume',title:'Resume'},isRequired:true}]}}})
    }
    if(url==='https://api.ashbyhq.com/applicationForm.submit'){
      expect(options.body.get('jobPostingId')).toBe(id)
      expect(options.body.get('resume_1').type).toBe('application/pdf')
      return Response.json({success:true,results:{submittedFormInstance:{id:'fixture-receipt'},formMessages:{blocked:false}}})
    }
    throw Error('Unexpected request')
  }
  try{
    await expect(ashbySubmit(app.id,false)).rejects.toThrow('approve')
    await ashbySubmit(app.id,true)
    expect(called).toHaveLength(2)
    expect(read().applications.find(a=>a.id===app.id).receipt).toBe('fixture-receipt')
  }finally{
    globalThis.fetch=realFetch
    delete process.env.ASHBY_API_KEY
    delete process.env.ASHBY_BOARD
  }
})

test('branching workflows support restricted connections and reject cycles',async()=>{
  const {compileGraph,inputFor}=await import('../server/workflow-graph.mjs')
  const kinds=['Find matches','Tailor resumes','Queue applications']
  const nodes=[{id:'a',kind:kinds[0]},{id:'b',kind:kinds[1]},{id:'c',kind:kinds[2]}]
  const graph=compileGraph({nodes,edges:[{source:'a',target:'b',sourceOnly:'Ashby',minimum:80},{source:'a',target:'c',sourceOnly:'Naukri',minimum:75}]},kinds)
  const done=new Map([['a',{jobs:[{id:'one',source:'Ashby',match:{score:91}},{id:'two',source:'Naukri',match:{score:90}},{id:'three',source:'Ashby',match:{score:70}}],contacts:[]}]])
  expect(inputFor(graph,done,'b').jobs.map(j=>j.id)).toEqual(['one'])
  expect(inputFor(graph,done,'c').jobs.map(j=>j.id)).toEqual(['two'])
  expect(()=>compileGraph({nodes,edges:[...graph.edges,{source:'b',target:'a'}]},kinds)).toThrow('cannot loop')
})

test('job board connection uses the signed-in Chrome page and captures the open posting',async({browser})=>{
  process.env.WAYPOINT_DB=':memory:'
  const {connectBoard,verifyBoard,disconnectBoard,captureBoardJob,syncBoard}=await import('../server/board-connections.mjs')
  const ctx=await browser.newContext()
  const origin='https://www.foundit.in'
  const posting=origin+'/job/frontend-engineer-example-44900298'
  const launcher=chromium.launchPersistentContext
  const launches=[]
  chromium.launchPersistentContext=async(path,options)=>{launches.push(options);return ctx}
  await ctx.route('**/*',route=>{
    const url=route.request().url()
    if(url===origin+'/')return route.fulfill({contentType:'text/html',body:'<button onclick="document.querySelector(\'form\').hidden=false">Login</button><form hidden><input type="password" aria-label="Password"></form>'})
    if(url===origin+'/profile')return route.fulfill({contentType:'text/html',body:'<a href="/profile">My Profile</a><button>Sign out</button>'})
    if(url===posting)return route.fulfill({contentType:'text/html',body:'<h1>Frontend Engineer</h1><script type="application/ld+json">{"@type":"JobPosting","title":"Frontend Engineer","description":"<p>Build the product</p>","hiringOrganization":{"name":"Example Inc"}}</script>'})
    return route.abort()
  })
  try{
    const connected=await Promise.all([connectBoard('foundit'),connectBoard('foundit')])
    expect(connected.map(result=>result.status)).toEqual(['signing-in','signing-in'])
    expect(launches).toHaveLength(1)
    expect(launches[0]).toMatchObject({headless:true,viewport:{width:1280,height:800}})
    expect(ctx.pages()).toHaveLength(1)
    await connectBoard('foundit')
    expect(ctx.pages()).toHaveLength(1)
    const page=ctx.pages()[0]
    await expect(page.getByLabel('Password')).toBeVisible()
    expect((await verifyBoard('foundit')).status).toBe('signing-in')
    await page.goto(origin+'/profile')
    expect((await verifyBoard('foundit')).status).toBe('connected')
    // That also starts a background sync. Join it, because a second check is
    // refused while one is running.
    await syncBoard('foundit')
    await page.goto(posting)
    expect(await captureBoardJob('foundit')).toMatchObject({title:'Frontend Engineer',company:'Example Inc',description:'Build the product',url:posting})
    await page.setContent('<h1>Access Denied</h1><p>The board refused access.</p>')
    expect((await verifyBoard('foundit')).status).toBe('restricted')
    expect((await connectBoard('foundit')).status).toBe('restricted')
    expect(ctx.pages().filter(page=>page.url()===posting)).toHaveLength(1)
    await page.goto(origin+'/profile')
    expect((await verifyBoard('foundit')).status).toBe('connected')
    await syncBoard('foundit')
    await ctx.addCookies([{url:origin,name:'fixture',value:'signed-in'},{url:'https://example.test',name:'elsewhere',value:'keep'}])
    expect((await disconnectBoard('foundit')).status).toBe('disconnected')
    expect(await ctx.cookies(origin)).toEqual([])
    expect((await ctx.cookies('https://example.test'))[0].value).toBe('keep')
  } finally {
    chromium.launchPersistentContext=launcher
    await ctx.close()
  }
})

test('Jobs leads to the five job board connections and the tracker',async({page,request})=>{
  // Other files in the same shard may have left a board connected.
  for(const id of ['naukri','foundit','instahyre','hirist','iimjobs'])await request.delete('/api/boards/'+id)
  await page.goto('/')
  await page.getByRole('button',{name:'Connect job boards',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Job boards'})).toBeVisible()
  for(const name of ['Naukri','Foundit','Instahyre','Hirist','IIM Jobs']){const link=page.getByRole('link',{name:'Open '+name+' in this profile',exact:true});await expect(link).toBeVisible();await expect(link).not.toHaveAttribute('target','_blank')}
  await page.getByRole('link',{name:'Applications',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Applications',exact:true})).toBeVisible()
  const blocked=await request.post('/api/applications/batch/auto',{data:{approved:false,jobIds:['sample-razorpay']}})
  expect(blocked.status()).toBe(400)
})

test('workflow canvas opens, adds and connects application nodes',async({page})=>{
  await page.goto('/workflows')
  await page.getByRole('button',{name:'Visual canvas',exact:true}).click()
  await expect(page.getByLabel('Step type')).toBeVisible()
  await page.getByLabel('Workflow name').fill('Canvas fixture')
  await page.getByLabel('Step type').selectOption('Find matches')
  await page.getByRole('button',{name:'Add node',exact:true}).click()
  await expect(page.locator('.react-flow__node').filter({hasText:'Find matches'}).first()).toBeVisible()
  await page.getByRole('button',{name:'Save workflow',exact:true}).click()
  await expect(page.getByRole('status')).toContainText('Workflow saved')
})

test('disabled browser automation does not queue an application',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const {read,change}=await import('../server/store.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {startJobApplication,applySelected}=await import('../server/apply/service.mjs')
  const before=read().applications.length
  const old=process.env.WAYPOINT_BROWSER_ENABLED
  process.env.WAYPOINT_BROWSER_ENABLED='0'
  try{
    await expect(startJobApplication('missing')).rejects.toThrow('posting is unavailable')
    await expect(applySelected(['missing'])).rejects.toThrow('Auto-apply is unavailable')
    expect(read().applications).toHaveLength(before)
    change(state=>{Object.assign(state.profile,{demo:false,name:'Example Applicant',email:'waypoint@example.test'});state.boardConnections={...state.boardConnections,naukri:{status:'connected',connectionMode:'chrome-profile'}}})
    const job=importJob({title:'Local Helper fixture',company:'Fixture',location:'Pune',url:'https://www.naukri.com/job-listings-local-helper-fixture-121226000911',posted:new Date().toISOString(),description:'Build machine learning applications.'})
    await expect(startJobApplication(job.id,{helper:true})).resolves.toMatchObject({next:'site',state:'Apply on job board'})
    await expect(startJobApplication(job.id)).rejects.toThrow('Auto-apply is unavailable')
  }finally{
    if(old===undefined)delete process.env.WAYPOINT_BROWSER_ENABLED
    else process.env.WAYPOINT_BROWSER_ENABLED=old
  }
})

test('one-click apply prepares and sends exactly one candidate application',async({browser})=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {startJobApplication}=await import('../server/apply/service.mjs')
  const url=ashby.replace('7a3d9986','7a3d9989')
  const ctx=await browser.newContext()
  const launch=chromium.launchPersistentContext
  chromium.launchPersistentContext=async()=>ctx
  await ctx.route('**/*',route=>route.request().url()===url?route.fulfill({contentType:'text/html',body:`<main><h1>AI one-click fixture</h1>
  <form onsubmit="event.preventDefault();document.querySelector('main').innerHTML='<h1>Application submitted</h1>'">
  <label for="_systemfield_name">Full name</label><input id="_systemfield_name" required>
  <label for="_systemfield_email">Email</label><input id="_systemfield_email" type="email" required>
  <label for="_systemfield_resume">Resume</label><input id="_systemfield_resume" type="file" required>
  <button type="submit">Submit application</button></form></main>`}):route.abort())
  try{
    change(s=>{Object.assign(s.profile,{demo:false,name:'Example Applicant',email:'waypoint@example.test',resume:'Developed machine learning software running in three regions.'})})
    const native=importJob({title:'AI Engineer',company:'Connection Fixture',location:'Pune',url:'https://www.naukri.com/job-listings-ai-engineer-connection-fixture-121226000983',posted:new Date().toISOString(),description:'Develop machine learning models.'})
    change(s=>{s.boardConnections={...s.boardConnections,naukri:{status:'connected',connectionMode:'chrome-profile'}}})
    const blocked=await startJobApplication(native.id)
    expect(blocked).toMatchObject({next:'site',url:native.url,state:'Apply on job board'})
    expect(read().applications.find(a=>a.id===blocked.appId)).toMatchObject({status:'Needs input',portal:{state:'Apply on job board'},receipt:''})
    change(s=>{delete s.boardConnections.naukri})
    const job=importJob({title:'AI one-click fixture',company:'Fixture',location:'Pune',url,posted:new Date().toISOString(),description:'Build production machine learning software.'})
    const result=await startJobApplication(job.id)
    expect(result.state).toBe('Submitted')
    const again=await startJobApplication(job.id)
    expect(again.appId).toBe(result.appId)
    const rows=read().applications.filter(a=>a.jobId===job.id)
    expect(rows).toHaveLength(1)
    expect(rows[0].receipt).toBe('Application submitted')
  }finally {
    chromium.launchPersistentContext=launch
    await ctx.close()
  }
})

test('native auto-apply completes known screening answers and pauses unknown questions',async({browser})=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {startJobApplication}=await import('../server/apply/service.mjs')
  const ctx=await browser.newContext()
  const launch=chromium.launchPersistentContext
  chromium.launchPersistentContext=async()=>ctx
  await ctx.route('**/*',route=>{
    const unknown=route.request().url().includes('000985')
    const label=unknown?'Describe your production deployment strategy':'Can you relocate?'
    return route.fulfill({contentType:'text/html',body:`<main><h1>AI screening fixture</h1><button id="apply-button" onclick="screening()">Apply</button></main>
      <script>window.sends=0;
      function receive(){window.sends++;document.querySelector('main').innerHTML='<h1>Application submitted</h1>'}
      function screening(){document.querySelector('main').innerHTML='<div role="dialog"><h1>AI screening fixture</h1><form onsubmit="event.preventDefault();receive()"><label for="answer">${label}</label><input id="answer" required><button type="submit">Submit</button></form></div>'}</script>`})
  })
  try{
    change(s=>{
      Object.assign(s.profile,{demo:false,name:'Example Applicant',email:'waypoint@example.test'})
      s.answers['can you relocate?']='Yes'
      s.boardConnections={...s.boardConnections,naukri:{status:'connected',connectionMode:'waypoint'}}
    })
    for(const [suffix,expected] of [['000984','Submitted'],['000985','Needs input']]){
      const job=importJob({title:'AI screening fixture',company:'Screening Fixture '+suffix,location:'Pune',url:'https://www.naukri.com/job-listings-ai-screening-fixture-121226'+suffix,posted:new Date().toISOString(),description:'Develop machine learning systems.'})
      const result=await startJobApplication(job.id)
      expect(result.state).toBe(expected)
      const app=read().applications.find(row=>row.id===result.appId)
      expect(app.status).toBe(expected)
      expect(app.receipt).toBe(expected==='Submitted'?'Application submitted':'')
      const page=ctx.pages().find(p=>p.url()===job.url)
      expect(await page.evaluate(()=>window.sends)).toBe(expected==='Submitted'?1:0)
      if(expected==='Submitted'){
        await startJobApplication(job.id)
        expect(await page.evaluate(()=>window.sends)).toBe(1)
      }
    }
  }finally{
    chromium.launchPersistentContext=launch
    await ctx.close()
  }
})

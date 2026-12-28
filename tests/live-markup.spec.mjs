// Card markup copied from the boards' public result pages on 22 December 2026.
import { test, expect } from '@playwright/test'
import { readBoardPage } from '../extension/board-page.js'
import { applyOnBoard } from '../extension/application-agent.js'
import { listingCandidates, visiblePosted } from '../server/board-listings.mjs'
import { DAY, HOUR, postingLabel, parsePublication, withinWindow } from '../shared/job-discovery.mjs'

const founditCard=(id,title,years,city,age)=>`<div><div class="job-card"><div class="job-card__container"><div class="job-card__card"><div class="job-card__content"><div class="job-card__main"><div class="card-header"><div class="card-header__content"><div class="card-header__details"><h2 class="jobCardTitle card-header__title" title="${title}"><a href="https://www.foundit.in/job/ai-ml-engineer-example-${id}" aria-label="${title}"><span><span class="bg_yellow-old">AI / ML</span> Engineer</span></a></h2><span class="jobCardCompany card-header__company"><a href="/search/example-587001-jobs-career" class="card-header__company-link"><span>Example ${id}</span></a></span></div></div></div><div class="card-body"><div class="card-body__meta"><div class="jobCardExperience card-body__experience"><label>${years}</label></div><div class="jobCardLocation card-body__location"><span>${city}, India</span></div></div><div class="skills"><p class="skills__label">Skills:</p><div class="skills__content"><p class="skills__list"><span class="skills__item"><span>Large Language Models (LLMs)</span>,&nbsp;</span><span class="skills__item"><span>Generative AI</span>,&nbsp;</span><span class="skills__item"><span>Python</span></span></p></div></div></div></div></div><div class="card-footer"><div class="card-footer__age"><label class="card-footer__age-label">${age}</label></div><button id="applyBtn">Apply Now</button></div></div></div></div></div>`

test('Foundit cards keep the date, experience, location and skills outside the title header',async({page})=>{
  const url='https://www.foundit.in/search/ai-ml-jobs'
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:`<title>22782 Ai Ml Jobs in India: Latest Ai Ml Jobs Vacancies 22 December 2026</title><main><nav><a href="/search/jobs-in-pune">Pune</a></nav><div class="seekerSearch_jobsList_jobs">${founditCard(70393566,'AI / ML Engineer','7-9 yrs','Bhubaneswar','Posted 15 hours ago')}${founditCard(70394922,'AI / ML Engineer','2-4 yrs','Hyderabad','Posted an hour ago')}</div></main>`}))
  await page.goto(url)
  const snapshot=await page.evaluate(readBoardPage,url)
  const rows=listingCandidates(snapshot,'Foundit',url)
  expect(snapshot.total).toBe(22782)
  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({title:'AI / ML Engineer',company:'Example 70393566',location:'Bhubaneswar, India',years:'7-9 years',posted:expect.stringMatching(/T/)})
  expect(rows[1]).toMatchObject({company:'Example 70394922',location:'Hyderabad, India',years:'2-4 years',posted:expect.stringMatching(/T/)})
  expect(rows[1].description).toContain('Large Language Models')
})

test('Naukri cards keep their skill tags and newest age label',async({page})=>{
  const url='https://www.naukri.com/ai-engineer-jobs?jobAge=3'
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:`<title>Page 2 - Ai Engineer Jobs - 43852 Ai Engineer Job Vacancies In December 2026</title><main><div class="srp-jobtuple-wrapper" data-job-id="231126026503"><div class="cust-job-tuple layout-wrapper"><div class="row1"><h2><a class="title" title="Gen Ai Engineer" href="https://www.naukri.com/job-listings-gen-ai-engineer-example-5-to-8-years-231126026503">Gen Ai Engineer</a></h2></div><div class="row2"><a class="comp-name mw-25" title="Example" href="https://www.naukri.com/example-jobs-careers-11244">Example</a></div><div class="row3"><span class="expwdth">5-8 Yrs</span><span class="locWdth">Hybrid - Hyderabad, Bengaluru</span></div><div class="row4"><span class="job-desc">Hands-on experience with Gen...</span></div><div class="row5"><ul class="tags-gt"><li class="dot-gt tag-li">MCP</li><li class="dot-gt tag-li">Python</li></ul></div><div class="row6"><span class="job-post-day">Few hours ago</span></div></div></div></main>`}))
  await page.goto(url)
  const snapshot=await page.evaluate(readBoardPage,url)
  const [row]=listingCandidates(snapshot,'Naukri',url)
  expect(snapshot.total).toBe(43852)
  expect(row).toMatchObject({company:'Example',years:'5-8 Yrs',description:'Hands-on experience with Gen... · Skills: MCP, Python'})
  expect(row.posted).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})

test('IIM Jobs and Hirist titles are separated from the employer, including confidential posts',async({page})=>{
  for(const [host,name] of [['www.iimjobs.com','IIM Jobs'],['www.hirist.com','Hirist']]){
    const url='https://'+host+'/k/generative-ai-jobs'
    const card=(id,text)=>`<div class="joblist-card-v2"><a href="/j/example-${id}?ref=kp"><div><h2 class="job-title">${text}</h2><div>5 - 9 yrs</div><div>Pune</div><div>Posted 2 days ago</div></div></a></div>`
    await page.route(url,route=>route.fulfill({contentType:'text/html',body:card(1754269,'Synechron - Senior Data Scientist - Generative AI')+card(1754270,'AI Strategy Consultant - GenAI/LLM Solutions')+card(1754271,'Capgemini - AI Engineer').replace('<div>Pune</div>','<div>15-35 LPA</div><div>Hyderabad/Chennai</div><div>4.4</div><div>16+ Reviews</div>')}))
    await page.goto(url)
    const rows=listingCandidates(await page.evaluate(readBoardPage,url),name,url)
    expect(rows[2]).toMatchObject({company:'Capgemini',location:'Hyderabad/Chennai'})
    expect(rows[0]).toMatchObject({company:'Synechron',title:'Senior Data Scientist - Generative AI',location:'Pune'})
    expect(rows[1]).toMatchObject({company:'Company not listed',title:'AI Strategy Consultant - GenAI/LLM Solutions'})
  }
})

test('board age labels become dates without inventing a time',()=>{
  const now=Date.parse('2026-12-22T20:00:00Z') // 01:30 on 23 December in India
  const date=label=>visiblePosted('',label,now)
  expect(date('Few hours ago')).toBe('2026-12-23')
  expect(date('Posted today')).toBe('2026-12-23')
  expect(date('Yesterday')).toBe('2026-12-22')
  expect(date('1 day ago')).toBe('2026-12-22')
  expect(date('Posted a day ago')).toBe('2026-12-22')
  expect(date('1 week ago')).toBe('2026-12-16')
  expect(date('3+ weeks ago')).toBe('2026-12-02')
  expect(date('30+ days ago')).toBe('2026-11-23')
  expect(date('an hour ago')).toBe('2026-12-22T18:00:00.000Z')
  expect(date('5 minutes ago')).toBe('2026-12-22T19:54:00.000Z')
  expect(date('Just now')).toBe('2026-12-22T19:59:00.000Z')
  expect(date('Actively hiring')).toBe('')
  const day=posted=>({posted:posted+'T00:00:00.000Z',postingPrecision:'day',dateBasis:'Published'})
  expect(withinWindow(day('2026-12-23'),DAY,now)).toBe(true)
  expect(postingLabel(day('2026-12-23'),now)).toBe('Posted today')
  expect(withinWindow(day('2026-12-23'),HOUR,now)).toBe(false)
  expect(withinWindow(day('2026-12-22'),DAY,now)).toBe(false)
  expect(withinWindow(day('2026-12-22'),2*DAY,now)).toBe(true)
  expect(withinWindow(day('2026-12-15'),8*DAY,now)).toBe(false)
  expect(withinWindow(day('2026-12-25'),DAY,now)).toBe(false)
  expect(parsePublication('2026-12-23')).toMatchObject({postingPrecision:'day'})
})

const packet={job:{title:'AI Engineer',company:'Example'},profile:{name:'Ada Example'},answers:[]}
const applied="document.body.innerHTML='Application submitted successfully';window.sent=(window.sent||0)+1"
test('a sticky copy of the same Apply button counts as one choice',async({page})=>{
  const body=`<div><div class="sticky"><button class="apply" onclick="${applied}">Apply</button><button class="apply" onclick="${applied}">Apply</button></div><h1>Example - AI Engineer</h1><h2>Job Description</h2></div>`
  await page.setContent(body)
  expect(await page.evaluate(applyOnBoard,{...packet,probe:true})).toMatchObject({state:'Ready',control:'Apply',controls:2})
  expect(await page.evaluate(()=>window.sent)).toBeUndefined()
  expect((await page.evaluate(applyOnBoard,packet)).state).toBe('Submitted')
  expect(await page.evaluate(()=>window.sent)).toBe(1)
})

test('two Apply buttons for different jobs are never treated as copies',async({page})=>{
  for(const body of [
    '<div><h1>AI Engineer</h1></div><div><h2>Data Engineer</h2><button class="apply">Apply</button></div><div><h2>ML Engineer</h2><button class="apply">Apply</button></div>',
    '<h1>AI Engineer</h1><h2><a href="/other">Data Engineer</a></h2><button class="apply">Apply</button><button class="apply">Apply</button>'
  ]){
    await page.setContent('<main>'+body+'</main><script>document.onclick=()=>{window.clicked=true}</script>')
    expect((await page.evaluate(applyOnBoard,packet)).state).toBe('Needs input')
    expect(await page.evaluate(()=>window.clicked)).toBeFalsy()
  }
})

test('employer-site applications and signed-out boards explain what to do next',async({page})=>{
  await page.setContent('<main><section><h1>AI Engineer</h1><button>Apply on company site</button></section></main><script>document.onclick=()=>{window.clicked=true}</script>')
  expect(await page.evaluate(applyOnBoard,packet)).toMatchObject({state:'Needs input',message:expect.stringContaining('its own website')})
  await page.setContent('<main><h1>AI Engineer</h1><button>Login to apply</button></main>')
  expect(await page.evaluate(applyOnBoard,packet)).toMatchObject({state:'Needs input',message:expect.stringContaining('sign-in')})
  expect(await page.evaluate(()=>window.clicked)).toBeFalsy()
})

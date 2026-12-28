import { test, expect } from '@playwright/test'
import { chromium } from 'playwright'
import { readBoardPage } from '../extension/board-page.js'

test('captures IIM Jobs feed data embedded in accessible listing links',async()=>{
  const browser=await chromium.launch({headless:true})
  try{
    const page=await browser.newPage()
    await page.route('https://www.iimjobs.com/jobfeed',route=>route.fulfill({contentType:'text/html',body:'<main><a href="https://www.iimjobs.com/j/amgen-senior-associate-data-science-1752241" aria-label="logo_1752241 Amgen - Senior Associate - Data Science premium_icon 2 - 5 yrs . Hyderabad Posted 5 days ago Data Science Analytics Machine Learning"><span>Amgen - Senior Associate - Data Science</span></a></main>'}))
    await page.goto('https://www.iimjobs.com/jobfeed')
    const snapshot=await page.evaluate(readBoardPage,'https://www.iimjobs.com/jobfeed')
    expect(snapshot.links[0]).toMatchObject({company:'Amgen',years:'2-5 years',location:'Hyderabad',age:'5 days ago'})
    expect(snapshot.links[0].url).toContain('/j/amgen-senior-associate-data-science-1752241')
  }finally{await browser.close()}
})

test('captures Instahyre recommendation cards with their stable job ID',async()=>{
  const browser=await chromium.launch({headless:true})
  try{
    const page=await browser.newPage()
    await page.route('https://www.instahyre.com/candidate/opportunities/',route=>route.fulfill({contentType:'text/html',body:'<main><div><a id="employer-profile-opportunity"><h3>Connect and Heal - Full Stack AI Engineer</h3></a><p>Bangalore</p><p>Connect and Heal builds virtual care services for patients and clinicians.</p><ul id="job-skills-443351"><li>LangGraph</li></ul></div></main>'}))
    await page.goto('https://www.instahyre.com/candidate/opportunities/')
    const snapshot=await page.evaluate(readBoardPage,'https://www.instahyre.com/candidate/opportunities/')
    expect(snapshot.links[0]).toMatchObject({title:'Full Stack AI Engineer',company:'Connect and Heal',location:'Bangalore'})
    expect(snapshot.links[0].url).toMatch(/\/job-443351-full-stack-ai-engineer-at-connect-and-heal-bangalore\/$/)
  }finally{await browser.close()}
})

test('captures Foundit result links with adjacent company, location, experience and age',async()=>{
  const browser=await chromium.launch({headless:true})
  try{
    const page=await browser.newPage()
    await page.route('https://www.foundit.in/search/ai-ml-jobs',route=>route.fulfill({contentType:'text/html',body:'<main><article class="job-card"><h2><a href="https://www.foundit.in/job/ai-ml-engineer-acme-bengaluru-7035">AI/ML Engineer, Generative AI</a></h2><a href="https://www.foundit.in/search/acme-jobs">Acme AI</a><span class="job-location">Bengaluru, India</span><span>4-6 yrs</span><span>Early Applicant Posted 23 hours ago</span><div class="skills">Python, LLM, Agentic AI, RAG</div></article></main>'}))
    await page.goto('https://www.foundit.in/search/ai-ml-jobs')
    const snapshot=await page.evaluate(readBoardPage,'https://www.foundit.in/search/ai-ml-jobs')
    expect(snapshot.links.filter(row=>row.url.includes('/job/')&&row.company==='Acme AI').at(-1)).toMatchObject({title:'AI/ML Engineer, Generative AI',company:'Acme AI',location:'Bengaluru, India',years:'4-6 years',age:'23 hours ago'})
  }finally{await browser.close()}
})

test('captures Hirist role data from the complete result link label',async()=>{
  const browser=await chromium.launch({headless:true})
  try{
    const page=await browser.newPage()
    await page.route('https://www.hirist.com/c/ai-ml-jobs',route=>route.fulfill({contentType:'text/html',body:'<main><a href="https://www.hirist.com/j/acme-ai-engineer-1777700">logo_1777700 Acme AI - AI Engineer - Generative AI 4 - 6 yrs Bengaluru Posted 2 days ago Python LLM Agentic AI</a></main>'}))
    await page.goto('https://www.hirist.com/c/ai-ml-jobs')
    const snapshot=await page.evaluate(readBoardPage,'https://www.hirist.com/c/ai-ml-jobs')
    expect(snapshot.links.filter(row=>row.url.includes('/j/')&&row.company==='Acme AI').at(-1)).toMatchObject({title:'AI Engineer - Generative AI',company:'Acme AI',location:'Bengaluru',years:'4-6 years',age:'2 days ago'})
  }finally{await browser.close()}
})

test('Hirist separates location from salary and skill lines on category pages',async({page})=>{
  const url='https://www.hirist.com/c/ai-ml-jobs?page=2'
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<a href="/j/example-applied-ai-scientist-1688485?ref=cl">Example - Applied AI Scientist<br>2 - 5 yrs<br>10-20 LPA<br>Hyderabad<br>Machine Learning<br>Python<br>Posted 1 week ago</a>'}))
  await page.goto(url)
  const snapshot=await page.evaluate(readBoardPage,url)
  expect(snapshot.links[0]).toMatchObject({company:'Example',title:'Applied AI Scientist',location:'Hyderabad',years:'2-5 years'})
})

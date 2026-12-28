import { expect, test } from '@playwright/test'
import { HOUR, DAY, experienceFromDescription, matchesAiSpecialty, matchesCity, matchesExperience, matchesRole, withinWindow } from '../shared/job-discovery.mjs'

test('publication time, accuracy, recency and relevant filters',()=>{
  const now=Date.parse('2026-12-17T20:00:00Z')
  const job={title:'Generative AI Engineer',description:'Build Python RAG services.',location:'Navi Mumbai',years:'2–4 years',posted:new Date(now-HOUR/2).toISOString(),dateBasis:'Published'}
  expect(withinWindow(job,HOUR,now)).toBe(true)
  expect(withinWindow({...job,postingPrecision:'day'},2*HOUR,now)).toBe(false)
  expect(withinWindow({...job,dateBasis:'Last updated'},DAY,now)).toBe(false)
  expect(withinWindow({...job,dateBasis:'First seen'},DAY,now)).toBe(false)
  expect(withinWindow({...job,posted:new Date(now-30*DAY).toISOString()},30*DAY,now)).toBe(false)
  expect(matchesRole(job,'ai')).toBe(true)
  expect(matchesAiSpecialty(job,'genai')).toBe(true)
  expect(matchesAiSpecialty(job,'agents')).toBe(true)
  expect(matchesAiSpecialty(job,'vision')).toBe(false)
  expect(matchesRole({...job,title:'AI Account Executive'},'ai')).toBe(false)
  expect(matchesCity(job,'Mumbai')).toBe(true)
  expect(matchesCity(job,'Pune')).toBe(false)
  expect(matchesExperience(job,'1:3')).toBe(true)
  expect(matchesExperience(job,'6:100')).toBe(false)
})

test('directory shows current jobs by city and time backed by an original link',async({page,request})=>{
  const listing=(title,location,age)=>({title,location,company:'Fixture Inc',years:'1–3 years',description:'Build machine learning applications with Python and RAG.',posted:new Date(Date.now()-age).toISOString()})
  await request.post('/api/jobs',{data:{...listing('AI Engineer', 'Mumbai', HOUR/2),url:'https://fixture.example/jobs/new-ai'}})
  await request.post('/api/jobs',{data:{...listing('Older AI Engineer','Mumbai',31*DAY),url:'https://fixture.example/jobs/old-ai'}})
  await request.post('/api/jobs',{data:{...listing('Fixture ML Engineer','Pune',2*DAY),url:'https://fixture.example/jobs/pune-ml'}})
  await page.goto('/?role=ai&city=Mumbai&age=1h')
  await expect(page.getByRole('heading',{name:'AI / ML jobs in Mumbai'})).toBeVisible()
  await expect(page.getByRole('button',{name:'AI Engineer',exact:true})).toBeVisible()
  await expect(page.getByText('Older AI Engineer')).toHaveCount(0)
  await page.getByRole('button',{name:'View details',exact:true}).first().click()
  await expect(page.getByRole('link',{name:'View original posting'})).toHaveAttribute('href','https://fixture.example/jobs/new-ai')
  await page.getByRole('button',{name:'Back to jobs'}).click()
  await page.getByRole('button',{name:/^Filters/}).click()
  await page.getByRole('button',{name:'Pune',exact:true}).click()
  await expect(page.getByRole('button',{name:'Fixture ML Engineer',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'3 days',exact:true}).click()
  await expect(page.getByRole('button',{name:'Fixture ML Engineer',exact:true})).toBeVisible()
  const unsafe=await request.post('/api/applications/start',{data:{approved:false,jobId:'placeholder'}})
  expect(unsafe.status()).toBe(400)
})

test('All time includes older listings and keeps the newest first by default',async({page,request})=>{
  const older={title:'Older Generative AI Engineer',location:'Mumbai',company:'All Time Fixture',years:'1–3 years',description:'Build generative AI systems.',posted:new Date(Date.now()-31*DAY).toISOString(),url:'https://fixture.example/jobs/older-genai'}
  const fresh={...older,title:'Fresh Agentic AI Engineer',posted:new Date(Date.now()-HOUR/2).toISOString(),url:'https://fixture.example/jobs/fresh-agentic'}
  expect((await request.post('/api/jobs',{data:older})).ok()).toBe(true)
  expect((await request.post('/api/jobs',{data:fresh})).ok()).toBe(true)
  await page.goto('/?role=ai&city=Mumbai&age=all')
  await expect(page.getByRole('heading',{name:'Older Generative AI Engineer'})).toBeVisible()
  const titles=await page.locator('.listing-title').allTextContents()
  expect(titles.indexOf('Fresh Agentic AI Engineer')).toBeLessThan(titles.indexOf('Older Generative AI Engineer'))
  await expect(page.getByRole('combobox',{name:'Sort jobs'})).toHaveValue('date')
  await page.getByRole('button',{name:/^Filters/}).click()
  await expect(page.getByRole('button',{name:'Any time',exact:true})).toHaveAttribute('aria-pressed','true')
  const posted=await page.getByRole('group',{name:'Posted'}).boundingBox()
  const experience=await page.getByRole('group',{name:'Experience they ask for'}).boundingBox()
  expect(experience.y).toBeGreaterThanOrEqual(posted.y+posted.height)
})

test('default feed keeps listings with unknown publication dates without calling them fresh',async({page,request})=>{
  const response=await request.post('/api/jobs',{data:{title:'Undated Instahyre AI Engineer',location:'Bengaluru',company:'Undated Fixture',years:'1–3 years',description:'Build machine learning and generative AI systems.',source:'Instahyre',url:'https://fixture.example/jobs/undated-ai'}})
  expect(response.ok()).toBe(true)
  await page.goto('/?role=ai&city=Bengaluru&age=8d')
  await expect(page.getByRole('heading',{name:'Undated Instahyre AI Engineer'})).toBeVisible()
  await expect(page.getByText('Posting date unavailable')).toBeVisible()
  await expect(page.getByRole('button',{name:/^New today/})).toHaveText('New today 0')
})


test('finds explicit experience in employer descriptions and keeps unlisted roles optional',async({page,request})=>{
  expect(experienceFromDescription('Experience: 5–8+ years. Build and deploy services.')).toEqual({years:'5–8+ years',experienceBasis:'role'})
  expect(experienceFromDescription('Experience Machine Learning (3+ years) Deep Learning (2+ years) What we look forPeople who want to learn.')).toEqual({years:'3+ years',experienceBasis:'skill'})
  expect(experienceFromDescription('Experience: 4+ years (2–3 years relevant Tagetik experience)')).toEqual({years:'4+ years',experienceBasis:'role'})
  expect(experienceFromDescription('For 7 years we have partnered with employers. Preferred: 5 years of experience.')).toBeNull()
  expect(experienceFromDescription('Extensive years of hands-on experience deploying ML')).toBeNull()
  for(const [name,description] of [
    ['AI Engineer with published experience','Experience: 1–3 years building models.'],
    ['AI Engineer with unlisted experience','Develop machine learning systems.'],
    ['AI Engineer outside range','Experience: 5–8 years building models.']
  ]){
    const url='https://fixture.example/jobs/'+name.toLowerCase().replaceAll(' ','-')
    const response=await request.post('/api/jobs',{data:{title:name,location:'Kochi',company:'Experience Fixture',description,posted:new Date().toISOString(),url}})
    expect(response.ok()).toBe(true)
  }
  await page.goto('/?role=ai&city=Kochi&exp=1%3A3')
  await expect(page.getByText('1 job matches this experience. 1 does not say.')).toBeVisible()
  await expect(page.getByRole('heading',{name:'AI Engineer with published experience'})).toBeVisible()
  await expect(page.getByRole('heading',{name:'AI Engineer with unlisted experience'})).toHaveCount(0)
  await page.getByRole('button',{name:'Show them too'}).click()
  await expect(page.getByRole('heading',{name:'AI Engineer with unlisted experience'})).toBeVisible()
  await expect(page.getByText('Experience unlisted',{exact:true})).toBeVisible()
  await expect(page.getByRole('heading',{name:'AI Engineer outside range'})).toHaveCount(0)
})

import { test, expect } from '@playwright/test'
test('an unchanged workspace is not sent again, and every change is',async({page,request})=>{
  const get=since=>request.get('/api/workspace'+(since?'?since='+since:'')).then(response=>response.json())
  const first=await get()
  expect(first.jobs.length).toBeGreaterThan(0)
  expect(await get(first.revision)).toEqual({unchanged:true,revision:first.revision})
  const added=await (await request.post('/api/jobs',{data:{title:'Cache check engineer',company:'Example',location:'Pune',url:'https://fixture.example/jobs/cache-check',description:'Python'}})).json()
  const second=await get(first.revision)
  expect(second.revision).not.toBe(first.revision)
  expect(second.jobs.find(job=>job.id===added.id)).toMatchObject({title:'Cache check engineer',match:{score:expect.any(Number)}})
  // A change outside the job list counts as well.
  await request.patch('/api/profile',{data:{name:'Cache Example',email:'cache@example.test'}})
  expect((await get(second.revision)).profile.name).toBe('Cache Example')
  // The page shows a change that another tab made.
  await page.goto('/?role=all&age=all')
  await page.getByLabel('Filter jobs').fill('Cache check')
  await expect(page.locator('.listing-card')).toHaveCount(1)
})

test('the job list comes without the long texts, and a job shows its text when it is opened',async({page,request})=>{
  const text='About us\n\nWe build tools for hospitals.\n\nYou will deploy LLM applications with PyTorch.'
  const added=await (await request.post('/api/jobs',{data:{title:'Text Check Engineer',company:'Example',location:'Pune',url:'https://fixture.example/jobs/text-check',description:text}})).json()
  const row=(await (await request.get('/api/workspace')).json()).jobs.find(job=>job.id===added.id)
  expect(row).not.toHaveProperty('description')
  expect(row).not.toHaveProperty('shortened')
  // The filters still know what the text says.
  expect(row).toMatchObject({textLength:text.length,aiRole:true,areas:expect.arrayContaining(['genai','ml'])})
  expect((await (await request.get('/api/jobs/'+added.id+'/text')).json()).text).toBe(text)
  expect((await request.get('/api/jobs/unknown/text')).status()).toBeGreaterThanOrEqual(400)
  let fail=true
  await page.route('**/api/jobs/*/text',route=>fail?route.abort():route.continue())
  await page.goto('/jobs?role=ai&specialty=ml&age=all')
  await page.getByLabel('Filter jobs').fill('Text Check')
  await page.getByRole('button',{name:'Text Check Engineer'}).click()
  await expect(page.getByText('The job text did not load.')).toBeVisible()
  fail=false
  await page.getByRole('button',{name:'Try again'}).click()
  await expect(page.getByText('We build tools for hospitals.')).toBeVisible()
  // A text that was cut says so.
  await request.post('/api/jobs',{data:{title:'Long Text Engineer',company:'Example',location:'Pune',url:'https://fixture.example/jobs/long-text',description:'Python and RAG. '.repeat(1200)}})
  await page.goto('/jobs?role=all&age=all')
  await page.getByLabel('Filter jobs').fill('Long Text')
  await page.getByRole('button',{name:'Long Text Engineer'}).click()
  await expect(page.getByText('The posting goes on.')).toBeVisible()
})

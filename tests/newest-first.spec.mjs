// The lists about your profile start with the newest job that suits you.
import { test, expect } from '@playwright/test'

const hours=count=>new Date(Date.now()-count*3600000).toISOString()
const job=(id,title,score,more)=>({id,title,company:'Order '+id,location:'Pune',mode:'Remote',years:'1-3 years',salary:'',type:'Full-time',skills:['Python'],source:'Naukri',url:'https://www.naukri.com/job-listings-'+id,
  posted:hours(1),dateBasis:'Published',postingPrecision:'time',firstSeen:hours(1),sample:false,match:{score,relevant:true,points:score,factors:[],matched:['Python'],missing:[],reasons:[],gaps:[]},...more})
const jobs=[
  job('old-strong','AI Engineer Old Strong',99,{posted:hours(70)}),
  job('undated','AI Engineer Undated',90,{posted:'',dateBasis:'First seen'}),
  job('updated-old','AI Engineer Updated Old',95,{posted:hours(200),dateBasis:'Last updated'}),
  job('updated-new','AI Engineer Updated New',70,{posted:hours(80),dateBasis:'Last updated'}),
  job('new-fair','AI Engineer New Fair',74,{posted:hours(1)}),
  job('new-far','AI Engineer New Far',38,{posted:hours(0.5)}),
  job('mid-strong','AI Engineer Mid Strong',80,{posted:hours(5)}),
  job('old-far','AI Engineer Old Far',45,{posted:hours(50)}),
  job('us-old','AI Engineer US Old',69,{posted:hours(60),reach:'us'}),
  job('us-new','AI Engineer US New',62,{posted:hours(2),reach:'us'})
]
test.beforeEach(async({page})=>page.route('**/api/workspace',async route=>{
  const response=await route.fetch(),data=await response.json()
  await route.fulfill({response,json:{...data,jobs,hidden:[],saved:[],applications:[],profile:{...data.profile,demo:false,name:'Ada Example',title:'AI Engineer',roles:'AI Engineer',skills:'Python'}}})
}))
const order=page=>page.locator('.listing-title').allTextContents().then(list=>list.map(title=>title.replace('AI Engineer ','')))

test('For you shows new jobs that suit you first, and says where the others begin',async({page})=>{
  await page.goto('/jobs')
  await expect(page.getByRole('heading',{name:'Jobs for you'})).toBeVisible()
  await expect(page.getByRole('combobox',{name:'Sort jobs'})).toHaveValue('date')
  expect(await order(page)).toEqual(['New Fair','Mid Strong','Old Strong','Updated New','Updated Old','Undated','New Far','Old Far'])
  const grid=await page.locator('.listing-grid').innerText()
  expect(grid.indexOf('Undated')).toBeLessThan(grid.indexOf('Less close to your profile'))
  expect(grid.indexOf('Less close to your profile')).toBeLessThan(grid.indexOf('New Far'))
  await page.getByRole('combobox',{name:'Sort jobs'}).selectOption('score')
  expect(await order(page)).toEqual(['Old Strong','Updated Old','Undated','Mid Strong','New Fair','Updated New','Old Far','New Far'])
  await expect(page.getByText('Less close to your profile')).toHaveCount(0)
})
test('the US tab and Home start with the newest too',async({page})=>{
  await page.goto('/jobs?reach=us&role=all&age=all')
  await expect(page.getByRole('heading',{name:'US remote jobs'})).toBeVisible()
  expect(await order(page)).toEqual(['US New','US Old'])
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Best matches, newest first'})).toBeVisible()
  expect(await order(page)).toEqual(['Mid Strong','Old Strong','Updated Old','Undated'])
})

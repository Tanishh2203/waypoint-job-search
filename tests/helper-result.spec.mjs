// A result from the Helper must reach the workspace once, and an unclear
// application must not be sent again too early.
import { test, expect } from '@playwright/test'

const setup=async(request,id)=>{
  await request.patch('/api/profile',{data:{name:'Ada Example',title:'AI Engineer',roles:'AI Engineer',email:'ada@example.test'}})
  const {code}=await (await request.post('/api/boards/naukri/chrome-code')).json()
  const url='https://www.naukri.com/job-listings-ai-engineer-'+id
  await request.post('/api/chrome/import',{headers:{Origin:'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'},data:{code,url:'https://www.naukri.com/mnjuser/recommendedjobs',snapshot:{scripts:[],links:[{url,title:'R&amp;D AI Engineer',company:'Result '+id,location:'Pune',date:new Date().toISOString()}]}}})
  const workspace=async()=>(await request.get('/api/workspace')).json()
  const job=(await workspace()).jobs.find(item=>item.url===url)
  const start=async()=>(await request.post('/api/applications/start',{data:{jobId:job.id,approved:true,helper:true,protocol:2}})).json()
  return {job,start,app:async()=>(await workspace()).applications.find(item=>item.jobId===job.id)}
}
test('the same result can be saved twice, and an unclear click cannot be repeated at once',async({request})=>{
  const {start,app}=await setup(request,'121226000981')
  const begun=await start(),send=(path,data)=>request.post('/api/applications/'+begun.appId+path,{data})
  const unclear={attempt:begun.attempt,state:'Unconfirmed',message:'No receipt',clicked:true}
  expect((await send('/helper-result',unclear)).ok()).toBe(true)
  const again=await send('/helper-result',unclear)
  expect(again.ok()).toBe(true)
  expect(await again.json()).toMatchObject({state:'Unconfirmed'})
  // The board may need minutes to show it, so an open Apply proves nothing yet.
  const early=await (await send('/board-check',{state:'Ready'})).json()
  expect(early).toMatchObject({status:'Unconfirmed',message:expect.stringContaining('It can take a few minutes to show a new application')})
  expect((await app()).status).toBe('Unconfirmed')
  // The posting's own status settles it at any time.
  await send('/board-check',{state:'Submitted',receipt:'Shown on the posting: Applied'})
  expect(await app()).toMatchObject({status:'Submitted',receipt:'Shown on the posting: Applied'})
})
test('after ten minutes an open Apply button allows another try',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs')
  const {recordBoardCheck}=await import('../server/apply/service.mjs')
  const {importJob}=await import('../server/jobs.mjs')
  const {queue}=await import('../server/applications.mjs')
  const app=queue(importJob({title:'Later check',company:'Example',location:'Pune',url:'https://www.naukri.com/job-listings-later-check-121226000982',description:'Python'}).id)
  const set=minutes=>change(state=>{Object.assign(state.applications.find(item=>item.id===app.id),{status:'Unconfirmed',clickedAt:new Date(Date.now()-minutes*60000).toISOString()})})
  const status=()=>read().applications.find(item=>item.id===app.id).status
  set(9);recordBoardCheck(app.id,{state:'Ready'});expect(status()).toBe('Unconfirmed')
  set(11);recordBoardCheck(app.id,{state:'Ready'});expect(status()).toBe('Needs input')
})
test('a result survives a restart of the engine and a reload of the page',async({page,request})=>{
  const {job,start,app}=await setup(request,'121226000983')
  expect(job.title).toBe('R&D AI Engineer')
  const begun=await start()
  await page.goto('/applications')
  await expect(page.getByRole('heading',{name:'R&D AI Engineer'}).first()).toBeVisible()
  let failures=0
  await page.route('**/helper-result',route=>{failures++;return route.fulfill({status:502,contentType:'text/html',body:'<h1>Bad Gateway</h1>'})})
  const result={attempt:begun.attempt,state:'Submitted',receipt:'Naukri receipt 983',message:'Confirmed'}
  const message=await page.evaluate(async([id,result])=>{
    const {saveResult}=await import('/src/helper.js')
    return saveResult(id,result,[100,100]).catch(error=>error.message)
  },[begun.appId,result])
  expect(message).toContain('kept in this browser')
  expect(failures).toBe(3)
  expect((await app()).status).toBe('Unconfirmed')
  await page.unroute('**/helper-result')
  await page.reload()
  await expect.poll(async()=>(await app()).receipt).toBe('Naukri receipt 983')
  expect(await page.evaluate(()=>localStorage.getItem('waypoint-results'))).toBe('{}')
})

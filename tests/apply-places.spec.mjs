// Page data shaped like the boards' own on 23 December 2026.
import { test, expect } from '@playwright/test'
import { readBoardPage } from '../extension/board-page.js'
import { applyPlaces, markPlaces } from '../extension/apply-places.js'

test('Naukri’s own data tells which jobs go to the employer’s website, in every section',async({page})=>{
  const url='https://www.naukri.com/mnjuser/recommendedjobs'
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:`<main><div role="tablist"><button role="tab" aria-selected="true">Applies</button><button role="tab" aria-selected="false">Searches</button></div><section id="jobs"></section><script>
    const jobs=document.querySelector('#jobs')
    const sections=[[['221226500001',true],['221226000002',false]],[['221226500003',true],['221226000004',undefined]]]
    const render=index=>{jobs.innerHTML='';for(const [id,site] of sections[index]){
      const card=document.createElement('article');card.className='jobTuple';card.dataset.jobId=id
      card.innerHTML='<a href="/job-listings-ai-engineer-example-'+id+'">AI Engineer '+id+'</a><button class="subTitle">Example</button>'
      const job={jobId:id,title:'AI Engineer',...(site===undefined?{}:{companyApplyJob:site})}
      card['__reactFiber$abc']={memoizedProps:{className:'jobTuple'},return:{memoizedProps:null,return:{memoizedProps:{job},return:null}}}
      jobs.append(card)
    }}
    render(0)
    document.querySelectorAll('[role=tab]').forEach((tab,index,all)=>tab.addEventListener('click',()=>{all.forEach(item=>item.setAttribute('aria-selected',String(item===tab)));render(index)}))
  </script></main>`}))
  await page.goto(url)
  await page.evaluate(applyPlaces,'start')
  const snapshot=await page.evaluate(readBoardPage)
  const found=await page.evaluate(applyPlaces,'finish')
  expect(found).toEqual({221226500001:true,221226000002:false,221226500003:true})
  expect(await page.evaluate(()=>'waypointApplyPlaces' in window)).toBe(false)
  const marked=markPlaces(snapshot,found).links.filter(row=>row.external).map(row=>row.url.slice(-12))
  expect([...new Set(marked)].sort()).toEqual(['221226500001','221226500003'])
  // One look is enough on a page that the user has open.
  expect(await page.evaluate(applyPlaces,'finish')).toEqual({221226500001:true,221226000002:false})
})

test('Foundit’s data names the employer’s link only for jobs it passes on',async({page})=>{
  const url='https://www.foundit.in/search/ai-ml-jobs'
  const job=(id,more)=>({id,locations:[{city:'Pune'}],quickApplyJob:0,...more.before,jdUrl:'/job/ai-engineer-example-pune-'+id,skills:[{text:'Python'}],...more.after})
  const data=JSON.stringify({data:[
    job(70400001,{after:{redirectUrl:'https://careers.example.com/1'}}),job(70400002,{}),
    job(70400003,{before:{redirectUrl:'https://careers.example.com/3'}}),job(70400004,{after:{redirectUrl:null}})
  ]})
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<main></main><script>self.__next_f=[];self.__next_f.push('+JSON.stringify([1,data]).replace(/</g,'\\u003c')+')</script>'}))
  await page.goto(url)
  expect(await page.evaluate(applyPlaces,'finish')).toEqual({70400001:true,70400002:false,70400003:true,70400004:false})
})

test('other pages give no answer, and an unreadable answer marks nothing',async({page})=>{
  await page.route('https://www.hirist.com/**',route=>route.fulfill({contentType:'text/html',body:'<div data-job-id="1690272"></div>'}))
  await page.goto('https://www.hirist.com/c/ai-ml-jobs')
  expect(await page.evaluate(applyPlaces,'start')).toEqual({})
  expect(markPlaces({links:[{url:'https://www.naukri.com/job-listings-x-221226500001'}]},null).links[0].external).toBeUndefined()
  expect(markPlaces(null,{})).toBeNull()
})

test('a job for the employer’s website is saved as one, but never undoes a sent application',async({request})=>{
  const headers={Origin:'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'},url='https://www.naukri.com/ai-engineer-jobs?jobAge=3'
  const link=(id,more)=>({url:'https://www.naukri.com/job-listings-ai-engineer-place-'+id,title:'AI Engineer',company:'Place '+id,location:'Pune',date:new Date().toISOString(),...more})
  const {code}=await (await request.post('/api/boards/naukri/chrome-code')).json()
  const send=async(data,links)=>{const reply=await request.post('/api/chrome/import',{headers,data:{url,...data,snapshot:{scripts:[],links}}});expect(reply.ok(),await reply.text()).toBe(true);return reply.json()}
  const place=async id=>(await (await request.get('/api/workspace')).json()).jobs.find(job=>job.company==='Place '+id)
  const {token}=await send({code},[link(221226510001,{external:true}),link(221226510002),link(221226510003),link(221226510004,{external:'yes'})])
  expect((await place(221226510001)).external).toBe(true)
  for(const id of [221226510002,221226510003,221226510004])expect((await place(id)).external).toBeUndefined()
  const sent=await request.post('/api/applications/applied',{data:{job:{...link(221226510003),source:'Naukri'}}})
  expect(sent.ok(),await sent.text()).toBe(true)
  await send({token},[link(221226510002,{external:true}),link(221226510003,{external:true})])
  expect((await place(221226510002)).external).toBe(true)
  const third=await place(221226510003)
  const data=await (await request.get('/api/workspace')).json()
  expect(data.applications.find(app=>app.jobId===third.id).status).toBe('Submitted')
  expect(third.external).toBeUndefined()
  await request.post('/api/chrome/disconnect',{headers,data:{board:'naukri',token}})
})

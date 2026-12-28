// Old jobs and jobs for other roles leave the list by themselves.
import { test, expect } from '@playwright/test'

const day=86400000,ago=days=>new Date(Date.now()-days*day).toISOString()
const job=(id,extra={})=>({id,title:'AI Engineer',company:'Company '+id,location:'Pune',mode:'Remote',salary:'',years:'',type:'Full-time',description:'Build agents with Python.',url:'https://jobs.example.test/'+id,source:'Feed',sourceId:'feed',skills:['Python'],
  posted:ago(1),dateBasis:'Published',firstSeen:ago(1),sample:false,...extra})
const profile={demo:false,roles:'AI Engineer',skills:'Python',experience:'2',locations:'Pune, Remote'}

test('only recent jobs for your roles stay, and everything you worked with',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const {read}=await import('../server/store.mjs'),{tidyJobs}=await import('../server/jobs.mjs'),{isPast}=await import('../server/job-key.mjs')
  const start=()=>{
    const state=structuredClone(read()),old={posted:ago(20),firstSeen:ago(20)}
    Object.assign(state.profile,profile)
    state.jobs=[job('new'),job('edge',{posted:ago(14.5)}),job('old',old),job('other-role',{title:'Graphic Designer',skills:[]}),job('no-date',{posted:'',dateBasis:'First seen'}),job('no-date-old',{...old,posted:'',dateBasis:'First seen'}),
      ...['applied','saved','resume','referral','mail'].map(id=>job(id,{...old,title:'Graphic Designer'})),job('mine',{title:'Graphic Designer',posted:ago(40),byHand:true}),job('mine-old',{...old,byHand:true}),job('demo',{...old,sample:true})]
    state.applications=[{id:'a',jobId:'applied',status:'Submitted'}];state.saved=['saved'];state.resumes=[{id:'r',jobId:'resume'}];state.sequences=[{id:'s',jobId:'referral'}];state.inbox=[{id:'m',jobId:'mail'},{id:'n',jobId:''}]
    return state
  }
  const used=['applied','saved','resume','referral','mail'],left=state=>state.jobs.map(item=>item.id)
  const state=start()
  expect(tidyJobs(state)).toBe(4)
  expect(left(state)).toEqual(['new','edge','no-date',...used,'mine','demo'])
  expect(tidyJobs(state)).toBe(0)
  // Its list still shows a job without a date, which must not look new again.
  expect(isPast(state)(job('no-date-old'))).toBe(true)
  expect(isPast(state)(job('old'))).toBe(false)

  const longer=start();longer.settings.keepDays=30;tidyJobs(longer)
  expect(left(longer)).toEqual(['new','edge','old','no-date','no-date-old',...used,'mine','mine-old','demo'])
  const always=start();always.settings.keepDays=0;always.jobs.push(job('ancient',{posted:ago(900)}));tidyJobs(always)
  expect(left(always)).toContain('ancient')
  expect(left(always)).not.toContain('other-role')
  // Without target roles nobody can say what does not fit.
  const open=start();open.profile.roles='';open.profile.title='';tidyJobs(open)
  expect(left(open)).toContain('other-role')
  expect(left(open)).not.toContain('old')
})

test('lists and boards do not bring old jobs or other roles',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs'),{refresh}=await import('../server/jobs.mjs')
  const {createChromeProfileCode,importFromChromeProfile}=await import('../server/board-connections.mjs')
  const original=structuredClone(read()),realFetch=globalThis.fetch,texts=[]
  const row=(id,title,days)=>({id,title,location:{name:'Pune, India'},absolute_url:'https://boards.greenhouse.io/fixture/jobs/'+id,first_published:ago(days),updated_at:ago(days)})
  const rows=[row(101,'AI Engineer',2),row(102,'AI Engineer II',40),row(103,'Office Manager',1),row(104,'AI Engineer III',50)]
  globalThis.fetch=async address=>{
    const id=String(address).match(/\/jobs\/(\d+)/)?.[1]
    if(!id)return Response.json({jobs:rows})
    texts.push(id)
    return Response.json({...rows.find(item=>String(item.id)===id),content:'Build agents with Python.'})
  }
  try{
    change(state=>{
      Object.assign(state.profile,profile)
      state.sources=[{id:'greenhouse:fixture',type:'Greenhouse',slug:'fixture',company:'Fixture',enabled:true}];state.lastSync=null
      state.jobs=[job('kept',{url:rows[3].absolute_url,sourceId:'greenhouse:fixture',platformId:'104',title:rows[3].title,posted:ago(50),firstSeen:ago(40),source:'Greenhouse'})]
      state.saved=['kept'];state.applications=[];state.resumes=[]
    })
    await refresh()
    expect(read().jobs.map(item=>item.title).sort()).toEqual(['AI Engineer','AI Engineer III'])
    expect(read().jobs.find(item=>item.id==='kept').archived).toBeFalsy()
    expect(texts).not.toContain('102')
    expect(texts).not.toContain('103')

    const page=(id,title,days)=>({code:'',url:'https://www.naukri.com/job-listings-'+id,snapshot:{heading:title,company:'Board Company',location:'Pune',description:'Build agents with Python every day.',date:ago(days),scripts:[],links:[]}})
    const {code}=await createChromeProfileCode('naukri')
    const first=await importFromChromeProfile({...page('ai-engineer-example-pune-1-to-3-years-221226000001','AI Engineer',1),code})
    expect(first).toMatchObject({added:1,message:'Listing imported.'})
    const again=(id,title,days)=>importFromChromeProfile({...page(id,title,days),token:first.token})
    expect((await again('ai-engineer-example-pune-1-to-3-years-221226000001','AI Engineer',1)).message).toBe('This listing is already in your workspace.')
    for(const [id,title,days] of [['ai-engineer-old-pune-1-to-3-years-221226000002','AI Engineer',30],['graphic-designer-pune-1-to-3-years-221226000003','Graphic Designer',1]])
      expect(await again(id,title,days)).toMatchObject({added:0,message:'Not added: this job is too old for your list or does not fit your roles.'})
  }finally{
    globalThis.fetch=realFetch
    change(state=>{for(const name of Object.keys(state))delete state[name];Object.assign(state,original)})
  }
})

test('you choose how long jobs stay, and jobs you add yourself are not judged',async({page,request})=>{
  const settings=async()=>(await (await request.get('/api/workspace')).json()).settings
  const added=await (await request.post('/api/jobs',{data:{title:'Pastry Chef',company:'Own Choice',location:'Pune',url:'https://fixture.example/own-choice'}})).json()
  try{
    await page.goto('/account')
    const choice=page.getByLabel('Remove jobs that are older than')
    await expect(choice).toHaveValue('15')
    await choice.selectOption('30')
    await expect.poll(async()=>(await settings()).keepDays).toBe(30)
    await page.reload()
    await expect(choice).toHaveValue('30')
    await request.patch('/api/settings',{data:{keepDays:-3}})
    expect((await settings()).keepDays).toBe(30)
    expect((await (await request.get('/api/workspace')).json()).jobs.some(item=>item.id===added.id)).toBe(true)
  }finally{await request.patch('/api/settings',{data:{keepDays:15}})}
})

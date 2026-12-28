import { test, expect } from '@playwright/test'
import { chromium } from 'playwright'

const fixtures=[
  ['naukri','Naukri','www.naukri.com','/software-engineer-jobs','/job-listings-example-developer-121226000911'],
  ['foundit','Foundit','www.foundit.in','/search/software-engineer-jobs','/job/example-developer-example-44900298'],
  ['instahyre','Instahyre','www.instahyre.com','/candidate/opportunities','/job-12345-example-developer/'],
  ['hirist','Hirist','www.hirist.com','/c/ai-ml-jobs','/j/example-developer-1555555'],
  ['iimjobs','IIM Jobs','www.iimjobs.com','/jobfeed','/j/example-developer-1777700']
]

test('the scheduler imports listings for each connected board and deduplicates repeat syncs',async({browser})=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs')
  const {boardConnections,scheduleBoardSync,syncBoard}=await import('../server/board-connections.mjs')
  const context=await browser.newContext()
  const launcher=chromium.launchPersistentContext
  chromium.launchPersistentContext=async()=>context
  let expired=false
  const visited=[]
  const list=Object.fromEntries(fixtures.flatMap(([id,name,host,feed,job])=>[
    ['https://'+host+feed,()=>{
      visited.push(id)
      if(id==='foundit'&&expired)return '<main><h1>Sign in</h1><input type=password></main>'
      const url='https://'+host+job
      return '<main><h1>'+name+' jobs</h1><a href="'+job+'?source=mail">Example Developer</a><a href="'+job+'?source=search">Example Developer</a><a href="https://unrelated.example'+job+'">Ignore</a></main>'
    }],
    ['https://'+host+job,()=>'<main><h1>Example Developer</h1><script type="application/ld+json">'+JSON.stringify({'@type':'JobPosting','title':'Example Developer','description':'<p>Build production software with Python.</p>','hiringOrganization':{name:'Example '+name}})+'</script></main>']
  ]))
  await context.route('**/*',route=>{
    const html=list[route.request().url()]?.()
    return html?route.fulfill({contentType:'text/html',body:html}):route.abort()
  })
  try {
    change(state=>{
      state.boardConnections=Object.fromEntries(fixtures.map(([id,,host,feed])=>[id,{status:'connected',suggestedUrl:'https://'+host+feed}]))
    })
    for(const [id,provider] of fixtures){
      await expect.poll(()=>{
        scheduleBoardSync()
        const board=boardConnections(read()).find(item=>item.id===id)
        return board.syncing?'running':board.sync?.status
      },{timeout:12000}).toBe('synced')
      expect(read().jobs.find(job=>!job.sample&&job.source===provider)).toMatchObject({title:'Example Developer',company:'Example '+provider,description:'Build production software with Python.'})
    }
    expect(visited).toEqual(fixtures.map(item=>item[0]))
    expect((await syncBoard('foundit')).added).toBe(0)
    expect(read().jobs.filter(job=>!job.sample)).toHaveLength(5)
    expired=true
    expect((await syncBoard('foundit')).status).toBe('sign-in')
    expect(boardConnections(read()).find(board=>board.id==='foundit').status).toBe('signing-in')
    expect(read().jobs.filter(job=>!job.sample)).toHaveLength(5)
  } finally {
    chromium.launchPersistentContext=launcher
    await context.close()
  }
})

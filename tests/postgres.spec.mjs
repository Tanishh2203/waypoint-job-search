import {test,expect} from '@playwright/test'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {PostgresStorage} from '../server/storage/postgres.mjs'

test('Postgres persists workspace and resume bytes, rolls back failures, and isolates workspace IDs',async()=>{
  const reservation=createServer().listen(0,'127.0.0.1')
  await new Promise(resolve=>reservation.once('listening',resolve))
  const port=reservation.address().port
  await new Promise(resolve=>reservation.close(resolve))
  const child=spawn(process.execPath,['tests/fixtures/postgres-server.mjs',String(port)],{stdio:['ignore','pipe','pipe']})
  child.stderr.on('data',chunk=>process.stderr.write(chunk))
  const stores=[]
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Test Postgres server did not start.')),15000)
      child.once('exit',()=>{clearTimeout(timer);reject(Error('Test Postgres server exited.'))})
      child.stdout.on('data',chunk=>{if(String(chunk).includes('READY')){clearTimeout(timer);resolve()}})
    })
    const options={connectionString:`postgresql://postgres:postgres@127.0.0.1:${port}/postgres`}
    const first=new PostgresStorage({...options,workspace:'first'});stores.push(first)
    first.call('putWorkspace',[JSON.stringify({profile:{name:'Fixture'},jobs:[{id:1}]})])
    first.call('putPdf',['fixture-hash',Buffer.from('%PDF-fixture')])
    const usage=first.call('usage')
    expect(usage.workspaces).toBeGreaterThan(0)
    expect(usage.database).toBeGreaterThan(usage.workspaces)
    first.call('begin')
    first.call('putWorkspace',[JSON.stringify({profile:{name:'Uncommitted'}})])
    first.call('rollback')
    expect(first.call('getWorkspace')).toMatchObject({profile:{name:'Fixture'},jobs:[{id:1}]})
    await first.close();stores.pop()
    const reopened=new PostgresStorage({...options,workspace:'first'});stores.push(reopened)
    expect(reopened.call('getWorkspace').profile.name).toBe('Fixture')
    expect(Buffer.from(reopened.call('getPdf',['fixture-hash'])).toString()).toBe('%PDF-fixture')
    const other=new PostgresStorage({...options,workspace:'second'});stores.push(other)
    expect(other.call('getWorkspace')).toBeNull()
    expect(other.call('getPdf',['fixture-hash'])).toBeNull()
  }finally{for(const storage of stores)await storage.close();child.kill('SIGTERM')}
})

test('retired demo links open the real workspace',async({page})=>{
  for(const path of ['/try','/welcome']){
    await page.goto(path)
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link',{name:'Jobs',exact:true})).toBeVisible()
    await expect(page.getByText('INTERACTIVE DEMO',{exact:true})).toHaveCount(0)
  }
})

test('Account shows where the workspace is stored and how large it is',async({page,request})=>{
  const usage=await (await request.get('/api/storage')).json()
  expect(usage).toEqual({backend:'sqlite',workspace:expect.any(Number)})
  await page.route('**/api/storage',route=>route.fulfill({json:{backend:'postgres',workspace:4300000,database:878000000,workspaces:861000000}}))
  await page.goto('/account')
  await expect(page.locator('.definition')).toContainText('Private cloud Postgres · workspace 4.3 MB')
  await expect(page.locator('.definition')).toContainText('878.0 MB in total · 861.0 MB for workspaces')
})

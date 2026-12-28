// Moving to a new server with your details and without the old jobs.
import { test, expect } from '@playwright/test'
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'
import { pastKeys } from '../server/job-key.mjs'

const job=(id,extra={})=>({id,title:'AI Engineer '+id,company:'Company '+id,location:'Pune',url:'https://jobs.example.test/'+id,source:'Feed',...extra})
test('the copy takes your details and applied jobs, leaves the rest, and only reads the old database',async({},info)=>{
  const reservation=createServer().listen(0,'127.0.0.1')
  await new Promise(resolve=>reservation.once('listening',resolve))
  const port=reservation.address().port
  await new Promise(resolve=>reservation.close(resolve))
  const child=spawn(process.execPath,['tests/fixtures/postgres-server.mjs',String(port)],{stdio:['ignore','pipe','inherit']})
  const address=`postgresql://postgres:secret-word@127.0.0.1:${port}/postgres`
  const query=async(text,values)=>{const client=new pg.Client({connectionString:address});await client.connect();try{return (await client.query(text,values)).rows}finally{await client.end()}}
  const copy=(file,url=address)=>new Promise(done=>execFile('node',['deploy/fresh-start.mjs',file],{env:{...process.env,DATABASE_URL:url}},(error,out,err)=>done({code:error?.code||0,out:out+err})))
  const file=info.outputPath('new.sqlite')
  try{
    await new Promise((resolve,reject)=>{child.once('exit',()=>reject(Error('Test Postgres server exited.')));child.stdout.on('data',chunk=>String(chunk).includes('READY')&&resolve())})
    // The database of another product: refuse it, and leave it as it is.
    const wrong=await copy(file)
    expect(wrong).toMatchObject({code:1,out:expect.stringContaining('holds no Waypoint data')})
    expect(await query("SELECT tablename FROM pg_tables WHERE schemaname='public'")).toEqual([])
    const unreachable=await copy(file,'postgresql://postgres:secret-word@127.0.0.1:1/postgres')
    expect(unreachable.code).toBe(1)
    expect(unreachable.out).not.toContain('secret-word')
    expect(existsSync(file)).toBe(false)

    const bytes=Buffer.from('%PDF-resume'),hash=createHash('sha256').update(bytes).digest('hex')
    const old={schema:2,freshSources:5,profile:{name:'Owner',demo:false,country:'India'},answers:{notice:'30 days'},masterPdf:{name:'cv.pdf',hash},
      jobs:[job('applied'),job('saved'),job('resume'),job('plain'),job('other'),job('demo',{sample:true})],
      saved:['saved'],resumes:[{id:'r',jobId:'resume'}],applications:[{id:'a',jobId:'applied',status:'Submitted'}],
      boardConnections:{naukri:{status:'connected'}},chromeProfileTokens:{naukri:'token-hash'},sources:[{id:'s'}],lastSync:{results:[{id:'s',date:'2026-12-23'}]}}
    await query('CREATE TABLE waypoint_workspaces (id text PRIMARY KEY, body jsonb NOT NULL)')
    await query('CREATE TABLE waypoint_resume_pdfs (workspace_id text, hash text, bytes bytea)')
    await query('INSERT INTO waypoint_workspaces VALUES ($1,$2)',['owner',JSON.stringify(old)])
    await query('INSERT INTO waypoint_resume_pdfs VALUES ($1,$2,$3)',['owner',hash,bytes])
    expect(await copy(file)).toMatchObject({code:0,out:expect.stringContaining('Left behind: 2 old job(s)')})

    const db=new DatabaseSync(file,{readOnly:true})
    const state=JSON.parse(db.prepare('SELECT body FROM workspace WHERE id=1').get().body)
    expect(Buffer.from(db.prepare('SELECT bytes FROM resume_pdf WHERE hash=?').get(hash).bytes)).toEqual(bytes)
    db.close()
    expect(state.jobs.map(item=>item.id)).toEqual(['applied','saved','resume'])
    const {jobs:_jobs,past,lastSync,...details}=state,{jobs:_old,lastSync:_sync,...before}=old
    expect(details).toEqual(before)
    expect(lastSync).toBeNull()
    expect(past.sort()).toEqual([job('plain'),job('other')].flatMap(pastKeys).sort())
    expect((await query('SELECT body FROM waypoint_workspaces'))[0].body).toEqual(old)
    // Run again, it does not replace the new workspace.
    expect(await copy(file)).toMatchObject({code:1,out:expect.stringContaining('already a workspace')})
  }finally{child.kill('SIGTERM')}
})

test('job lists and boards bring new jobs, and not the ones that were left behind',async()=>{
  process.env.WAYPOINT_DB=':memory:'
  const {change,read}=await import('../server/store.mjs'),{refresh}=await import('../server/jobs.mjs')
  const {createChromeProfileCode,importFromChromeProfile}=await import('../server/board-connections.mjs')
  const original=structuredClone(read()),realFetch=globalThis.fetch
  const row=(id,company)=>({id,jobTitle:'AI Engineer',companyName:company,jobGeo:'Anywhere',url:'https://jobicy.com/jobs/'+id,jobDescription:'Build agents with Python.',pubDate:new Date(Date.now()-86400000).toISOString()})
  globalThis.fetch=async()=>Response.json({jobs:[row(1,'Old One'),row(2,'New One'),row(3,'Old Twin'),row(4,'Applied One')]})
  const companies=()=>read().jobs.map(item=>item.company).sort()
  try{
    const applied={id:'x',title:'AI Engineer',company:'Applied One',location:'Anywhere',url:'https://jobicy.com/jobs/4',source:'Jobicy',sourceId:'jobicy:x',skills:[]}
    change(state=>{
      Object.assign(state.profile,{demo:false,roles:'AI Engineer',skills:'Python',experience:'2',locations:'Remote'})
      Object.assign(state,{sources:[{id:'jobicy:x',type:'Jobicy',slug:'x',company:'Jobicy',enabled:true}],jobs:[applied],applications:[{id:'a',jobId:'x',status:'Submitted'}],saved:[],resumes:[],lastSync:null,
        // Old Twin was listed by the company itself. Jobicy only has a copy.
        past:[{title:'AI Engineer',company:'Old One',url:'https://jobicy.com/jobs/1'},{title:'AI Engineer',company:'Old Twin',url:'https://boards.greenhouse.io/oldtwin/jobs/9'},
          {title:'Python AI Engineer',company:'Old Board',url:'https://www.foundit.in/job/python-ai-engineer-old-board-pune-70410001'}].flatMap(pastKeys)})
    })
    const result=await refresh()
    expect(companies()).toEqual(['Applied One','New One'])
    expect(result.results[0]).toMatchObject({count:2,added:1})
    // The same from a board that the Helper reads.
    const link=(name,id)=>({url:'https://www.foundit.in/job/python-ai-engineer-'+name+'-pune-'+id,title:'Python AI Engineer',company:name,location:'Pune',date:new Date(Date.now()-86400000).toISOString()})
    const {code}=createChromeProfileCode('foundit')
    const sent=await importFromChromeProfile({url:'https://www.foundit.in/search/ai-ml-jobs',code,snapshot:{links:[link('old-board',70410001),link('new-board',70410002)]}})
    expect(sent).toMatchObject({added:1,found:2})
    expect(companies()).toEqual(['Applied One','New One','new-board'])
  }finally{
    globalThis.fetch=realFetch
    change(state=>{for(const key of Object.keys(state))delete state[key];Object.assign(state,original)})
  }
})

import { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { PostgresStorage } from '../server/storage/postgres.mjs'

const source=resolve(process.env.WAYPOINT_DB||'data/waypoint.sqlite')
const db=new DatabaseSync(source,{readOnly:true})
let state,pdfs
try{
  state=JSON.parse(db.prepare('SELECT body FROM workspace WHERE id=1').get().body)
  pdfs=db.prepare('SELECT hash,bytes FROM resume_pdf').all()
}finally{db.close()}
state.boardConnections={};delete state.chromeProfileTokens
state.settings={...state.settings,autoRefresh:false,digest:false,whatsapp:false}
for(const app of state.applications){if(!['Submitted','Unconfirmed'].includes(app.status))delete app.portal}
for(const flow of state.workflows)flow.enabled=false
for(const sequence of state.sequences)if(sequence.status==='Active')sequence.status='Paused'
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,val])=>[key,canonical(val)])):value
const body=JSON.stringify(state)
const summary={jobs:state.jobs.length,applications:state.applications.length,pdfs:pdfs.length,sha256:createHash('sha256').update(body).digest('hex')}
if(!process.argv.includes('--execute')){
  console.log(JSON.stringify({mode:'dry-run',...summary,message:'No cloud connection made. Use --execute with DATABASE_URL to migrate into an empty workspace.'}))
}else{
  if(!process.env.DATABASE_URL)throw Error('Set DATABASE_URL securely before migrating.')
  const target=new PostgresStorage()
  try{
    target.call('begin')
    const existing=target.call('getWorkspace')
    if(existing&&(existing.profile?.demo===false||existing.applications?.length||existing.jobs?.some(job=>!job.sample)))throw Error('Target has personal data. Migration stopped without overwriting it.')
    target.call('putWorkspace',[body])
    for(const pdf of pdfs){
      if(createHash('sha256').update(pdf.bytes).digest('hex')!==pdf.hash)throw Error('Resume checksum verification failed.')
      target.call('putPdf',[pdf.hash,pdf.bytes])
    }
    const saved=target.call('getWorkspace')
    if(JSON.stringify(canonical(saved))!==JSON.stringify(canonical(state)))throw Error('Workspace content verification failed.')
    for(const pdf of pdfs)if(createHash('sha256').update(target.call('getPdf',[pdf.hash])).digest('hex')!==pdf.hash)throw Error('Uploaded resume checksum mismatch.')
    target.call('commit')
    console.log(JSON.stringify({mode:'migrated-and-verified',...summary}))
  }catch(error){target.call('rollback');throw error}finally{await target.close()}
}

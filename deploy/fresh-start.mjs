// Start on a new server with your details and without the old jobs.
//   DATABASE_URL=… node deploy/fresh-start.mjs <new SQLite file>
// Only reads the old Postgres database. Jobs you applied to, saved or made a
// résumé for come along, because the application list refers to them.
import pg from 'pg'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { keptIds, pastKeys } from '../server/job-key.mjs'

export function freshStart(state){
  const kept=keptIds(state)
  const jobs=state.jobs.filter(job=>kept.has(job.id)),left=state.jobs.filter(job=>!job.sample&&!kept.has(job.id))
  // An opening that comes along must stay recognizable as the same job.
  const own=new Set(jobs.flatMap(pastKeys))
  const past=[...new Set([...(state.past||[]),...left.flatMap(pastKeys)])].filter(value=>!own.has(value))
  return {state:{...state,jobs,past,lastSync:null},left:left.length}
}
async function readOld(connectionString,workspace){
  const client=new pg.Client({connectionString,connectionTimeoutMillis:20000,statement_timeout:60000})
  client.on('error',()=>{})
  try{
    await client.connect()
    await client.query('BEGIN READ ONLY')
    const state=(await client.query('SELECT body FROM waypoint_workspaces WHERE id=$1',[workspace])).rows[0]?.body
    const pdfs=(await client.query('SELECT hash,bytes FROM waypoint_resume_pdfs WHERE workspace_id=$1',[workspace])).rows
    await client.query('COMMIT')
    return {state,pdfs}
  }finally{await client.end().catch(()=>{})}
}
async function main(target){
  if(!target)throw Error('Name the new database file.')
  if(existsSync(target))throw Error('There is already a workspace on this server. Nothing was changed.')
  const old=await readOld(process.env.DATABASE_URL,process.env.WAYPOINT_WORKSPACE_ID||'owner').catch(error=>{
    // The original message can contain parts of the address.
    if(error.code==='42P01')throw Error('That database holds no Waypoint data. Check that it is the address of the waypoint project.')
    throw Error('Could not read the old database ('+(error.code||'no answer')+'). Check the address, and in Supabase that the waypoint project is not paused.')
  })
  if(!old.state?.profile||old.state.profile.demo)throw Error('That database holds no saved profile. Nothing was copied.')
  for(const pdf of old.pdfs)if(createHash('sha256').update(pdf.bytes).digest('hex')!==pdf.hash)throw Error('A résumé file arrived damaged. Nothing was copied.')
  const {state,left}=freshStart(old.state),part=target+'.part'
  process.umask(0o077)
  rmSync(part,{force:true})
  const db=new DatabaseSync(part)
  try{
    db.exec('CREATE TABLE workspace (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);CREATE TABLE resume_pdf (hash TEXT PRIMARY KEY, bytes BLOB NOT NULL)')
    db.prepare('INSERT INTO workspace VALUES (1,?)').run(JSON.stringify(state))
    const add=db.prepare('INSERT INTO resume_pdf VALUES (?,?)')
    for(const pdf of old.pdfs)add.run(pdf.hash,pdf.bytes)
  }finally{db.close()}
  renameSync(part,target)
  console.log('Copied your profile, '+old.pdfs.length+' résumé file(s), '+state.applications.length+' application(s) and '+state.jobs.length+' job(s) that belong to them.')
  console.log('Left behind: '+left+' old job(s). The old database was not changed.')
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)await main(process.argv[2]).catch(error=>{console.error(error.message);process.exit(1)})

import { DatabaseSync, backup } from 'node:sqlite'
import { existsSync, chmodSync } from 'node:fs'
import { resolve } from 'node:path'

const source=resolve(process.env.WAYPOINT_DB||'data/waypoint.sqlite')
const target=process.argv[2]&&resolve(process.argv[2])
if(!target||target===source||existsSync(target))throw Error('Choose a new destination for the cloud database snapshot.')
const original=new DatabaseSync(source,{readOnly:true})
try{await backup(original,target)}finally{original.close()}
chmodSync(target,0o600)
const db=new DatabaseSync(target)
try{
  const state=JSON.parse(db.prepare('SELECT body FROM workspace WHERE id=1').get().body)
  state.boardConnections={}
  delete state.chromeProfileTokens
  state.settings={...state.settings,autoRefresh:true}
  // Local browser tabs and their approval tokens do not exist on the server.
  for(const app of state.applications){
    if(!app.portal||app.status==='Submitted'||app.status==='Unconfirmed')continue
    if(['Queued','Ready to apply','Needs input'].includes(app.status))delete app.portal
  }
  db.prepare('UPDATE workspace SET body=? WHERE id=1').run(JSON.stringify(state))
  console.log(`Snapshot prepared: ${state.jobs.length} job records and ${state.applications.length} applications.`)
}finally{db.close()}

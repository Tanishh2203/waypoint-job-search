import { workerData } from 'node:worker_threads'
import pg from 'pg'
const {port,workspace,connectionString}=workerData
const pool=new pg.Pool({connectionString,max:2,connectionTimeoutMillis:12000,idleTimeoutMillis:10000,statement_timeout:15000})
let transaction
pool.on('error',()=>{})
const query=(text,values)=> (transaction||pool).query(text,values)
const retryable=new Set(['08006','57P01','57P02','57P03','ECONNRESET','EPIPE','ETIMEDOUT','ECONNREFUSED'])
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function retryWorkspaceRead(){
  const inTransaction=Boolean(transaction)
  for(let attempt=0;attempt<3;attempt++){
    try{
      if(inTransaction&&!transaction){transaction=await pool.connect();await transaction.query('BEGIN')}
      const result=await query('SELECT body FROM waypoint_workspaces WHERE id=$1'+(transaction?' FOR UPDATE':''),[workspace])
      return result.rows[0]?.body||null
    }catch(error){
      if(!retryable.has(error.code)||attempt===2)throw error
      // Supavisor can close an idle or interrupted client. A failed transaction
      // cannot be reused, so start a fresh one before retrying the locked read.
      if(transaction){transaction.release(true);transaction=null}
      await pause(150*(attempt+1))
    }
  }
}
const actions={
  async init(){
    await query('CREATE TABLE IF NOT EXISTS waypoint_workspaces (id text PRIMARY KEY, body jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())')
    await query('CREATE TABLE IF NOT EXISTS waypoint_resume_pdfs (workspace_id text NOT NULL REFERENCES waypoint_workspaces(id), hash text NOT NULL, bytes bytea NOT NULL, PRIMARY KEY(workspace_id, hash))')
  },
  async getWorkspace(){return retryWorkspaceRead()},
  async seedWorkspace(body){await query('INSERT INTO waypoint_workspaces(id,body) VALUES($1,$2::jsonb) ON CONFLICT(id) DO NOTHING',[workspace,body])},
  async putWorkspace(body){await query('INSERT INTO waypoint_workspaces(id,body) VALUES($1,$2::jsonb) ON CONFLICT(id) DO UPDATE SET body=excluded.body,updated_at=now()',[workspace,body])},
  // Sizes only. Postgres keeps replaced copies of a row until it is vacuumed, so
  // these can be far larger than the workspace itself.
  async usage(){
    const {rows:[row]}=await query('SELECT pg_database_size(current_database())::float8 AS database,pg_total_relation_size($1::regclass)::float8 AS workspaces',['waypoint_workspaces'])
    return row
  },
  async begin(){
    if(transaction)throw Error('A database transaction is already open.')
    for(let attempt=0;attempt<3;attempt++){
      try{
        transaction=await pool.connect()
        await transaction.query('BEGIN')
        return
      }catch(error){
        transaction?.release(true);transaction=null
        if(!retryable.has(error.code)||attempt===2)throw error
        await pause(150*(attempt+1))
      }
    }
  },
  async commit(){try{await transaction.query('COMMIT')}finally{transaction.release();transaction=null}},
  async rollback(){if(transaction)try{await transaction.query('ROLLBACK')}finally{transaction.release();transaction=null}},
  async getPdf(hash){return (await query('SELECT bytes FROM waypoint_resume_pdfs WHERE workspace_id=$1 AND hash=$2',[workspace,hash])).rows[0]?.bytes||null},
  async putPdf(hash,bytes){await query('INSERT INTO waypoint_resume_pdfs(workspace_id,hash,bytes) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[workspace,hash,Buffer.from(bytes)])}
}
port.on('message',async({method,args,signal})=>{
  let response
  try{
    if(!Object.hasOwn(actions,method))throw Error('Unsupported storage operation.')
    response={value:await actions[method](...args)}
  }catch(error){
    console.error('Postgres operation failed:',method,error.code||error.name)
    // Never put a connection string or database credentials into an API error.
    response={error:'Postgres operation failed. Check the database connection and server logs.'}
  }
  port.postMessage(response)
  Atomics.store(signal,0,1);Atomics.notify(signal,0)
})

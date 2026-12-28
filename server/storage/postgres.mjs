import { Worker, MessageChannel, receiveMessageOnPort } from 'node:worker_threads'

// Keep the existing synchronous transaction API. SQL runs on a dedicated worker,
// and each change holds a Postgres row lock until commit or rollback.
export class PostgresStorage {
  constructor({connectionString=process.env.DATABASE_URL,workspace=process.env.WAYPOINT_WORKSPACE_ID||'owner'}={}){
    const url=new URL(connectionString)
    if(!['postgres:','postgresql:'].includes(url.protocol))throw Error('DATABASE_URL must be a Postgres connection string.')
    this.failed=false
    const channel=new MessageChannel()
    this.port=channel.port1
    this.worker=new Worker(new URL('./postgres-worker.mjs',import.meta.url),{workerData:{connectionString,workspace,port:channel.port2},transferList:[channel.port2]})
    this.worker.unref();this.port.unref()
    this.worker.on('error',()=>{this.failed=true})
    this.call('init')
  }
  call(method,args=[]){
    if(this.failed)throw Error('Postgres is unavailable. Restart the engine before retrying.')
    const signal=new Int32Array(new SharedArrayBuffer(4))
    this.port.postMessage({method,args,signal})
    if(Atomics.wait(signal,0,0,20000)==='timed-out'){
      this.failed=true;void this.worker.terminate()
      throw Error('Postgres timed out. Restart the engine and verify the last operation before retrying.')
    }
    const packet=receiveMessageOnPort(this.port)?.message
    if(!packet){this.failed=true;throw Error('Postgres response unavailable. Restart the engine.')}
    if(packet.error)throw Error(packet.error)
    return packet.value
  }
  close(){this.port.close();return this.worker.terminate()}
}

import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const production=JSON.parse(readFileSync(join(root,'deploy','production.json'),'utf8'))
const cloudApi=process.env.VITE_WAYPOINT_CLOUD_API||production.cloudApi||''
if(cloudApi){const url=new URL(cloudApi);if(url.protocol!=='https:'||url.origin!==cloudApi)throw Error('Use the cloud engine’s HTTPS origin without a trailing slash.')}
execFileSync('npm',['run','build'],{cwd:root,stdio:'inherit',env:{...process.env,VITE_WAYPOINT_CLOUD_API:cloudApi}})
const staging=mkdtempSync(join(tmpdir(),'waypoint-vercel-'))
try{
  cpSync(join(root,'dist'),join(staging,'public'),{recursive:true})
  const config=JSON.parse(readFileSync(join(root,'deploy','vercel.json'),'utf8'))
  if(cloudApi){
    const csp=config.headers[0].headers.find(header=>header.key==='Content-Security-Policy')
    csp.value=csp.value.replace('http://127.0.0.1:4317',cloudApi)
  }
  writeFileSync(join(staging,'vercel.json'),JSON.stringify(config))
  execFileSync('vercel',['deploy','--prod','--yes','--project','waypoint-tanish'],{cwd:staging,stdio:'inherit'})
}finally{rmSync(staging,{recursive:true,force:true})}

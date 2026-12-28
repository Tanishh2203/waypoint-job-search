// Point the website and Waypoint Helper to a backend at another address.
//   node deploy/use-engine.mjs https://new-address [folder Chrome loads the Helper from]
// Changes nothing unless the new backend answers. Then run: npm run deploy:vercel
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fail=message=>{console.error(message);process.exit(1)}
const root=process.env.WAYPOINT_ROOT||fileURLToPath(new URL('../',import.meta.url))
const [origin,folder]=process.argv.slice(2)
let address
try{address=new URL(origin)}catch{fail('Add the new address, for example https://engine.example.com')}
if(address.protocol!=='https:'||address.origin!==origin)fail('Use an https:// address without a slash or path at the end.')
const read=name=>readFileSync(join(root,name),'utf8')
const helperName=path=>JSON.parse(readFileSync(join(path,'manifest.json'),'utf8')).name
if(folder&&(!existsSync(join(folder,'manifest.json'))||helperName(folder)!==helperName(join(root,'extension'))))fail('That folder does not hold Waypoint Helper.')

const health=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(20000)}).then(response=>response.json()).catch(()=>null)
if(!health?.ok||!health.helper)fail('Waypoint does not answer at '+origin+'. Nothing was changed.')

const old=JSON.parse(read('deploy/production.json')).cloudApi
if(old===origin)console.log('The project already uses '+origin+'.')
else{
  const version=JSON.parse(read('extension/manifest.json')).version
  const next=version.replace(/\d+$/,last=>Number(last)+1)
  const files={
    'deploy/production.json':[[old,origin]],
    'extension/board-background.js':[[old,origin]],
    'extension/chrome-profile.js':[[old,origin]],
    'extension/manifest.json':[[old,origin],['"version": "'+version+'"','"version": "'+next+'"']],
    'shared/helper-version.mjs':[["'"+version+"'","'"+next+"'"]]
  }
  const changed=Object.entries(files).map(([name,pairs])=>{
    let text=read(name)
    for(const [from,to] of pairs){
      if(text.split(from).length!==2)fail('Expected '+from+' once in '+name+'. Nothing was changed.')
      text=text.replace(from,()=>to)
    }
    return [name,text]
  })
  for(const [name,text] of changed)writeFileSync(join(root,name),text)
  execFileSync('npm',['run','--silent','build:helper'],{cwd:root,stdio:'inherit'})
  console.log('Website and Helper '+next+' now use '+origin+'.')
}
if(folder){
  // The running Helper restarts when it sees the new manifest, so that goes last.
  const names=readdirSync(join(root,'extension')).filter(name=>!name.startsWith('.')&&name!=='manifest.json')
  for(const name of [...names,'manifest.json'])copyFileSync(join(root,'extension',name),join(folder,name))
  console.log('Helper files copied. Chrome picks them up by itself.')
}
console.log('Next: npm run deploy:vercel')

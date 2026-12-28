// Run the whole suite in isolated shards. Every shard has its own server and
// in-memory workspace, so results match `npm test`.
import { spawn } from 'node:child_process'
// The slowest tests use only their own browser and get a process to themselves.
// The other files share a workspace per shard, so keep their grouping stable.
const shards=3,alone='helper-background-apply'
const runs=[...Array.from({length:shards},(_,index)=>['--shard='+(index+1)+'/'+shards]),[alone+'(-update|-lists|-watched)?.spec'],[alone+'-forms','--grep=Naukri'],[alone+'-forms','--grep=on its own|changes around'],[alone+'-forms','--grep-invert=Naukri|on its own|changes around']]
const results=await Promise.all(runs.map((selection,index)=>new Promise(resolve=>{
  const n=index+1
  const child=spawn('npx',['playwright','test',...selection,'--output=test-results/shard-'+n,'--reporter=list'],{
    env:{...process.env,...(n>shards?{}:{WAYPOINT_TEST_IGNORE:alone}),WAYPOINT_TEST_PORT:String(4340+n),WAYPOINT_VITE_CACHE:'node_modules/.vite-shard-'+n}
  })
  let output=''
  child.stdout.on('data',data=>{output+=data});child.stderr.on('data',data=>{output+=data})
  child.on('close',code=>resolve({n,code,output}))
})))
const selectionName=n=>runs[n-1][0].replace(/\(.*$/,'')+(runs[n-1][1]?' ('+runs[n-1][1].split('=')[0].slice(2)+')':'')
let passed=0
for(const {n,code,output} of results){
  const count=Number(output.match(/(\d+) passed/)?.[1]||0)
  passed+=count
  console.log((n>shards?selectionName(n):'Shard '+n+'/'+shards)+': '+count+' passed'+(code?', exit '+code:''))
  if(code)console.log(output)
}
console.log(passed+' passed in total')
process.exit(results.some(result=>result.code)?1:0)

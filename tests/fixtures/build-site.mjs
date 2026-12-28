// Builds the online website into a folder of its own. Vite allows one build of
// a project at a time, and test files run side by side, so wait for a turn.
import { execFile } from 'node:child_process'

export async function buildSite(folder,engine){
  for(let turn=0;;turn++){
    const problem=await new Promise(resolve=>execFile('npx',['vite','build','--outDir',folder,'--emptyOutDir'],{env:{...process.env,VITE_WAYPOINT_CLOUD_API:engine}},(error,output,errors)=>resolve(error&&(errors||error.message))))
    if(!problem)return
    if(turn===20||!problem.includes('another Vite build process'))throw Error(problem)
    await new Promise(done=>setTimeout(done,400+Math.random()*600))
  }
}

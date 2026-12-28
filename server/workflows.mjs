import { now, read, change, notify } from './store.mjs'
import { withinWindow } from '../shared/job-discovery.mjs'
import { refresh, viewJobs } from './jobs.mjs'
import { queue, prepare } from './applications.mjs'
import { tailor } from './resume.mjs'
import { compileGraph, inputFor, linearGraph } from './workflow-graph.mjs'

export const stepKinds=['Refresh sources','Find matches','Keep eligible sources','Tailor resumes','Queue applications','Find referral contacts','Prepare outreach']
export const recipes=[
  { name:'Morning shortlist',steps:['Refresh sources','Find matches','Tailor resumes'],hours:24,minimum:70,limit:5 },
  { name:'Application review',steps:['Find matches','Keep eligible sources','Tailor resumes','Queue applications'],hours:24,minimum:75,limit:3 },
  { name:'Referral shortlist',steps:['Find matches','Find referral contacts','Prepare outreach'],hours:24,minimum:65,limit:3 }
]
async function execute(step,input,config,event){
  let {jobs,contacts}=input
  if(step==='Refresh sources'){
    const result=await refresh()
    event(result.total+' listings loaded')
  }
  if(step==='Find matches'){
    const state=read()
    jobs=viewJobs(state).filter(j=>!j.sample && !j.archived && withinWindow(j) && !state.hidden.includes(j.id) && j.match.score>=config.minimum).sort((a,b)=>b.match.score-a.match.score).slice(0,config.limit)
    event(jobs.length+' matching roles')
  }
  if(step==='Keep eligible sources'){
    jobs=jobs.filter(j=>j.url && (!config.sources?.length || config.sources.includes(j.source)))
    event(jobs.length+' roles continued through the source filter')
  }
  if(step==='Tailor resumes'){
    let count=0
    for(const job of jobs){
      const state=read()
      if(state.profile.demo || state.resumes.some(r=>r.jobId===job.id)) continue
      const resume=await tailor(state.profile,job,false)
      change(d=>{if(!d.resumes.some(r=>r.jobId===job.id)) d.resumes.unshift(resume)})
      count++
    }
    event(count+' resume drafts generated')
  }
  if(step==='Queue applications'){
    if(read().profile.demo){event('Add your profile to queue real applications','Needs input');return {jobs,contacts}}
    let count=0
    for(const job of jobs){
      if(read().applications.some(a=>a.jobId===job.id))continue
      const app=queue(job.id)
      try{await prepare(app.id)}catch{}
      count++
    }
    event(count+' applications queued for your review')
  }
  if(step==='Find referral contacts'){
    contacts=read().contacts.filter(c=>jobs.some(j=>j.company.toLowerCase()===c.company.toLowerCase()))
    event(contacts.length+' matching contacts in your directory')
  }
  if(step==='Prepare outreach'){
    let count=0
    change(state=>{
      for(const c of contacts){
        const j=jobs.find(j=>j.company.toLowerCase()===c.company.toLowerCase())
        if(!j || !c.email || c.optedOut || state.sequences.some(s=>s.contactId===c.id && s.jobId===j.id))continue
        state.sequences.unshift({id:crypto.randomUUID(),contactId:c.id,email:c.email,jobId:j.id,jobTitle:j.title,
          name:j.company+' · Referral',status:'Draft',messages:[],steps:[{subject:j.title+' at '+j.company,
          body:'Hi {{firstName}},\n\nI’m interested in the {{jobTitle}} opening at {{companyName}}. If you’re open to it, I’d appreciate any guidance.\n\nThanks,\n'+state.profile.name,waitHours:0}],
          weekdays:true,startHour:9,endHour:18,daily:5,thread:true})
        count++
      }
    })
    event(count+' outreach drafts awaiting approval')
  }
  return {jobs,contacts}
}
export async function runFlow(id) {
  const snapshot=read().workflows.find(f=>f.id===id)
  if(!snapshot)throw Error('Workflow not found.')
  const graph=compileGraph(snapshot.graph || linearGraph(snapshot.steps),stepKinds)
  const run={id:crypto.randomUUID(),workflowId:id,name:snapshot.name,revision:snapshot.revision,date:now(),status:'Running',steps:graph.nodes.map(n=>n.kind),graph,events:[]}
  change(state=>{
    if(state.runs.some(r=>r.workflowId===id && r.status==='Running' && Date.parse(r.date)>Date.now()-7200000))throw Error('This workflow is already running.')
    state.runs.unshift(run)
    state.runs=state.runs.slice(0,150)
  })
  const done=new Map()
  try{
    for(const node of graph.nodes){
      const emit=(text,status='Done')=>change(state=>{
        state.runs.find(r=>r.id===run.id).events.push({nodeId:node.id,step:node.kind,text,status,date:now()})
      })
      const input=inputFor(graph,done,node.id)
      const output=await execute(node.kind,input,snapshot,emit)
      done.set(node.id,output)
    }
    return change(state=>{
      const current=state.runs.find(r=>r.id===run.id)
      current.status=current.events.some(e=>e.status==='Needs input')?'Needs input':'Completed'
      current.finished=now()
      notify(state,'Workflow '+current.status.toLowerCase(),snapshot.name,'Workflows')
      return current
    })
  } catch(error){
    change(state=>{
      const current=state.runs.find(r=>r.id===run.id)
      current.status='Failed';current.error=error.message;current.finished=now()
    })
    throw error
  } finally{
    change(state=>{const current=state.workflows.find(f=>f.id===id);if(current)current.lastRun=now()})
  }
}

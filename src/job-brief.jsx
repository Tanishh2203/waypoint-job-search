// A long posting in a few lines, written by the model on this computer.
import React,{ useEffect,useState } from 'react'
import { Check, CircleAlert, Sparkles } from 'lucide-react'
import { helperModel } from './local-ai'
import { isCloud } from './hosted'
import { api } from './ui'

const store='waypoint-briefs',keyOf=job=>job.id+'|'+job.textLength
const saved=()=>{try{return JSON.parse(localStorage.getItem(store))||{}}catch{return {}}}
function keep(key,brief){
  const entries=Object.entries({...saved(),[key]:brief}).slice(-150)
  try{localStorage.setItem(store,JSON.stringify(Object.fromEntries(entries)))}catch{}
}
export function JobBrief({job}){
  const long=!job.sample&&job.textLength>=600,key=long?keyOf(job):''
  const [state,setState]=useState({key:'',brief:null,busy:false})
  useEffect(()=>{
    if(!key)return
    const known=saved()[key]
    if(known!==undefined){setState({key,brief:known,busy:false});return}
    let alive=true
    setState({key,brief:null,busy:false})
    // Somebody who only looks through the list does not need a summary.
    const timer=setTimeout(async()=>{
      if(isCloud&&!await helperModel()||!alive)return
      setState({key,brief:null,busy:true})
      const result=await api('/jobs/'+job.id+'/brief','POST',{}).catch(()=>null)
      if(result?.model)keep(key,result.brief)
      if(alive)setState({key,brief:result?.brief||null,busy:false})
    },900)
    return()=>{alive=false;clearTimeout(timer)}
  },[key])
  if(!key||state.key!==key)return null
  const {brief,busy}=state
  if(busy)return <div className="job-brief loading" role="status"><h3><Sparkles size={17}/>Reading this posting for you…</h3><i/><i/><i/></div>
  if(!brief)return null
  return <section className="job-brief" aria-label="In short">
    <h3><Sparkles size={17}/>In short</h3>
    {brief.work&&<p>{brief.work}</p>}
    <div>{brief.must.length>0&&<section><h4>They need</h4><ul>{brief.must.map(line=><li key={line}><Check size={16}/>{line}</li>)}</ul></section>}
      {brief.watch.length>0&&<section><h4>Know before you apply</h4><ul className="watch">{brief.watch.map(line=><li key={line}><CircleAlert size={16}/>{line}</li>)}</ul></section>}</div>
    <small>Summed up by the AI on your computer. The full text is below.</small>
  </section>
}

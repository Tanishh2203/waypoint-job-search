// The list of jobs comes without their long texts, which were most of what the
// page had to load. A text is read when its job is opened.
import React,{ useEffect,useState } from 'react'
import { api } from './ui'

const texts=new Map()
function useJobText(job){
  const key=job?.textLength?job.id+'|'+job.textLength:''
  const [failed,setFailed]=useState(''),[,renew]=useState(0),[attempt,setAttempt]=useState(0)
  useEffect(()=>{
    if(!key||texts.has(key))return
    let alive=true
    setFailed('')
    api('/jobs/'+job.id+'/text').then(({text})=>{texts.set(key,text);if(alive)renew(count=>count+1)},()=>alive&&setFailed(key))
    return()=>{alive=false}
  },[key,attempt])
  const text=texts.get(key)||''
  return {text,failed:failed===key&&!!key,loading:!!key&&!texts.has(key)&&failed!==key,retry:()=>{setFailed('');setAttempt(count=>count+1)}}
}
export function JobText({job,children}){
  const {text,failed,loading,retry}=useJobText(job)
  if(loading)return <div className="text-loading" role="status" aria-label="Loading the job text">{Array.from({length:9},(_,index)=><i key={index}/>)}</div>
  if(failed)return <p>The job text did not load. <button type="button" className="text-button" onClick={retry}>Try again</button></p>
  return text?children(text):<p>The job board did not give a description. Open the original posting to read it.</p>
}

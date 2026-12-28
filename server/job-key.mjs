import { createHash } from 'node:crypto'
import { openBoards } from '../shared/open-boards.mjs'
import { applicationTarget,targetKey } from './apply/targets.mjs'

const aliases = { 'nodejs':'node.js', 'node-js':'node.js', 'nextjs':'next.js', 'react.js':'react', 'reactjs':'react', 'k8s':'kubernetes', 'bangalore':'bengaluru', 'js':'javascript', 'ts':'typescript' }
export const normalize = (value='') => value.toLowerCase().trim().replace(/\s+/g,' ')
export const canonical = (value) => aliases[normalize(value)] || normalize(value)
export const hash = value => createHash('sha256').update(value).digest('hex').slice(0,24)
export const key = j => [j.company, j.title, j.location].map(canonical).join('|')
export const mergeKey=job=>{const target=applicationTarget(job.url);return target?targetKey(target):job.url||key(job)}
export const opening=job=>canonical(job.company)+'|'+canonical(job.title)
// These boards also carry openings that a company lists itself.
export const copies=new Set(Object.values(openBoards).map(board=>board.name))

// Jobs that you did something with stay, whatever happens to the lists.
export const keptIds=state=>new Set([...state.applications.map(app=>app.jobId),...(state.saved||[]),...(state.resumes||[]).map(resume=>resume.jobId),...(state.sequences||[]).map(sequence=>sequence.jobId),...(state.inbox||[]).map(message=>message.jobId)].filter(Boolean))

// A fresh start (deploy/fresh-start.mjs) leaves jobs behind and remembers them
// here, so that the lists and boards that still show them do not bring them back.
const short=value=>hash(value).slice(0,14)
export const pastKeys=job=>[short(mergeKey(job)),short('opening|'+opening(job))]
export function isPast(state){
  const past=new Set(state.past)
  return job=>past.size>0&&(past.has(short(mergeKey(job)))||copies.has(job.source)&&past.has(short('opening|'+opening(job))))
}

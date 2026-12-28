import { applicationTarget, sameApplication } from './apply/targets.mjs'
import { strip } from './jobs.mjs'
import { DAY, HOUR, experienceFromDescription, indiaDate, parsePublication } from '../shared/job-discovery.mjs'

const clean=value=>String(typeof value==='string'?value:'').replace(/\s+/g,' ').trim()
// Some boards put HTML codes into their job data, for example "R&amp;D".
const codes={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}
const decoded=value=>String(typeof value==='string'?value:'').replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(amp|lt|gt|quot|apos|nbsp));/gi,(whole,number,hex,name)=>{
  if(name)return codes[name.toLowerCase()]
  const point=number?Number(number):parseInt(hex,16)
  return point>31&&point<0x110000?String.fromCodePoint(point):whole
})
const label=value=>clean(decoded(value)).slice(0,180)
const usableTitle=text=>text.length>=4 && !/^(?:view|apply|details|read more|know more|view (?:details|job)|apply now|see job)$/i.test(text)
const usableCompany=text=>text.length>=2 && !/^(?:view company|company(?: name)?|confidential|posted by|recruiter|via)$/i.test(text)

export function boardJobMetadata(value){
  const entries=Array.isArray(value)?value:[value]
  return entries.flatMap(entry=>{
    if(!entry||typeof entry!=='object')return []
    if([entry['@type']].flat().includes('JobPosting'))return [entry]
    return ['@graph','itemListElement','mainEntity','item'].flatMap(key=>entry[key]?boardJobMetadata(entry[key]):[])
  })
}

function jobData(row){
  const address=[row.jobLocation].flat().find(Boolean)?.address
  const location=[address?.addressLocality,address?.addressRegion].map(label).filter(Boolean).join(', ')
  const type=[row.employmentType].flat().filter(Boolean).map(label).join(', ')
  const description=strip(row.description||'').slice(0,14000)
  const experience=experienceFromDescription(description)||{years:''}
  return {title:label(row.title||row.name),company:label(row.hiringOrganization?.name),location,
    description,mode:row.jobLocationType==='TELECOMMUTE'?'Remote':'',type,...experience,
    posted:Date.parse(row.datePosted)>0?row.datePosted:'',expires:Date.parse(row.validThrough)>0?row.validThrough:''}
}

// The boards publish relative labels for India. Keep day-level labels as an
// Indian calendar date so "today" stays today just after midnight there.
export function visiblePosted(value,label='',now=Date.now()){
  if(parsePublication(value))return value
  const text=String(label||'').trim().replace(/^posted\s*(?:on|:)?\s*/i,'')
  if(/^just now$/i.test(text))return new Date(now-60000).toISOString()
  // "Few hours ago" has no usable time, only the day it was posted.
  if(/^(?:today|(?:a )?few (?:minutes|hours) ago)$/i.test(text))return indiaDate(now)
  if(/^yesterday$/i.test(text))return indiaDate(now-DAY)
  const match=text.match(/^(\d{1,3}|an?|one)\s*\+?\s*(minutes?|mins?|hours?|hrs?|days?|weeks?|months?|[mhdw])(?:\s+ago)?$/i)
  if(!match)return ''
  const n=Number(match[1])||1,unit=match[2].toLowerCase()
  if(/^mo/.test(unit))return indiaDate(now-n*30*DAY)
  if(/^w/.test(unit))return indiaDate(now-n*7*DAY)
  if(/^d/.test(unit))return indiaDate(now-n*DAY)
  // Relative labels are rounded. Use the oldest compatible minute/hour for narrow windows.
  return new Date(now-(n+1)*(/^h/.test(unit)?HOUR:60000)).toISOString()
}
function targets(rows,provider){
  const pairs=rows.flatMap(row=>{
    const target=applicationTarget(row.url)
    return target?.provider===provider?[[target.key,{...row,target,url:target.url,source:provider}]]:[]
  })
  const byId=new Map()
  for(const [key,row] of pairs){
    const existing=byId.get(key)
    if(!existing)byId.set(key,row)
    else for(const [name,value] of Object.entries(row))if(value&&!existing[name])existing[name]=value
  }
  return [...byId.values()]
}
export function listingCandidates(snapshot,provider,base){
  const raw=snapshot.scripts.flatMap(text=>{try{return boardJobMetadata(JSON.parse(text))}catch{return []}})
  const structured=raw.map(row=>{
    let url
    try {url=new URL(row.url||row.mainEntityOfPage?.['@id']||row['@id'],base).href} catch {return null}
    return {...jobData(row),url}
  }).filter(Boolean)
  return targets([...structured,...snapshot.links.map(row=>({...row,title:label(row.title),company:label(row.company),posted:visiblePosted(row.date,row.age)}))],provider)
    .filter(row=>!row.expires||Date.parse(row.expires)>Date.now())
}
export function postingFromSnapshot(snapshot,target){
  const rows=snapshot.scripts.flatMap(text=>{try{return boardJobMetadata(JSON.parse(text))}catch{return []}})
  const exact=rows.find(row=>{
    try {return row.url&&sameApplication(target,new URL(row.url,target.url).href)}
    catch {return false}
  })
  const source=exact||rows.find(row=>label(row.title).toLowerCase()===label(snapshot.heading).toLowerCase())||
    (rows.length===1&&!rows[0].url?rows[0]:null)
  const job=source?jobData(source):{}
  return {...job,title:job.title||label(snapshot.heading),company:job.company||label(snapshot.company),
    location:job.location||label(snapshot.location),description:job.description||strip(snapshot.description).slice(0,14000),
    posted:job.posted||visiblePosted(snapshot.date,snapshot.age),url:target.url,source:target.provider}
}
export const completeListing=row=>usableTitle(row.title||'')&&usableCompany(row.company||'')&&(!row.expires||Date.parse(row.expires)>Date.now())

export { readBoardPage } from '../extension/board-page.js'

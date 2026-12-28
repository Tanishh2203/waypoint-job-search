const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const nativePatterns=[
  ['Naukri','naukri.com',/^\/job-listings-.+-(\d{10,20})$/i],
  ['Foundit','foundit.in',/^\/job\/[a-z0-9-]+-(\d{4,20})$/i],
  ['Instahyre','instahyre.com',/^\/job-(\d{3,20})-[a-z0-9-]+$/i],
  ['Hirist','hirist.com',/^\/j\/[a-z0-9-]+-(\d{4,20})(?:\.html)?$/i],
  ['IIM Jobs','iimjobs.com',/^\/j\/[a-z0-9-]+-(\d{4,20})(?:\.html)?$/i]
]
export const nativeBoard=provider=>nativePatterns.some(([name])=>name===provider)
export function applicationTarget(value){
  let url
  try { url=new URL(value) } catch { return null }
  if(url.protocol!=='https:' || url.username || url.password || url.port) return null
  const host=url.hostname
  const parts=url.pathname.split('/').filter(Boolean)
  if(host==='jobs.ashbyhq.com' && /^[a-z0-9_-]+$/i.test(parts[0]||'') && uuid.test(parts[1]||'') && parts.length<=3 && (!parts[2] || parts[2]==='application')){
    return {provider:'Ashby',url:url.origin+'/'+parts[0]+'/'+parts[1]+'/application',origin:url.origin,site:parts[0].toLowerCase(),key:parts[1].toLowerCase()}
  }
  if(/^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/i.test(host)){
    const job=parts.indexOf('job')
    if(job<1 || job>=parts.length-1) return null
    const apply=parts.indexOf('apply',job+1)
    const detail=apply<0?parts:parts.slice(0,apply)
    const remainder=apply<0?[]:parts.slice(apply+1)
    const req=detail.at(-1).match(/_([a-z0-9][a-z0-9_-]{2,90})$/i)?.[1]
    if(!req || detail.length<=job+1 || remainder.length>1 || remainder.length===1&&!/^(?:autofillWithResume|applyManually|useMyLastApplication)$/i.test(remainder[0]))return null
    return {provider:'Workday',url:url.origin+'/'+detail.join('/'),origin:url.origin,site:parts[job-1].toLowerCase(),key:req.toLowerCase()}
  }
  if(['boards.greenhouse.io','job-boards.greenhouse.io','job-boards.eu.greenhouse.io'].includes(host) &&
      parts.length===3 && /^[a-z0-9_-]+$/i.test(parts[0]) && parts[1]==='jobs' && /^\d{4,20}$/.test(parts[2])){
    return {provider:'Greenhouse',url:url.origin+'/'+parts.join('/'),origin:url.origin,site:parts[0].toLowerCase(),key:parts[2]}
  }
  for(const [provider,domain,pattern] of nativePatterns){
    if(host!==domain && host!=='www.'+domain)continue
    const path=url.pathname.replace(/\/$/,'')
    const key=path.match(pattern)?.[1]
    if(key){
      const origin='https://www.'+domain
      return {provider,url:origin+path+(provider==='Instahyre'?'/':''),origin,site:'',key}
    }
  }
  return null
}
export function sameApplication(expected,value){
  const observed=applicationTarget(value)
  return observed?.provider===expected.provider && observed.origin===expected.origin && observed.site===expected.site && observed.key===expected.key
}
export function submissionScopes(target,value){
  let url
  try { url=new URL(value) } catch { return false }
  if(sameApplication(target,value)) return true
  if(url.origin!==target.origin) return false
  if(target.provider==='Workday'){
    const parts=url.pathname.split('/').filter(Boolean).map(p=>p.toLowerCase())
    const site=parts[0]?.match(/^[a-z]{2}-[a-z]{2}$/)?parts[1]:parts[0]
    return site===target.site && parts.some(p=>p==='applicationcomplete' || p==='applicationconfirmation' || p==='application-success')
  }
  if(target.provider==='Ashby'){
    const trimmed=url.pathname.replace(/\/$/,'').toLowerCase()
    return ['submitted','confirmation','success'].some(s=>trimmed==='/'+target.site+'/'+target.key+'/application/'+s)
  }
  return false
}
export const targetKey=target=>[target.provider,target.origin,target.site,target.key].join('|')

export function targetForJob(job){
  const target=applicationTarget(job?.url)
  if(target || job?.source!=='Greenhouse')return target
  if(job.sourceId!=='greenhouse:'+job.slug || !/^[a-z0-9_-]+$/i.test(job.slug||'') || !/^\d{4,20}$/.test(job.platformId||''))return null
  return applicationTarget('https://job-boards.greenhouse.io/'+job.slug+'/jobs/'+job.platformId)
}

import { Parser } from 'htmlparser2'
import { applicationTarget } from './apply/targets.mjs'
// LinkedIn puts a job title in the subject, so its alerts are known by sender.
const alertSender=/@(?:[\w-]+\.)*linkedin\.com\b/i
export const alertSubject=(subject,from='')=>/^.*\b(?:jobalerts-noreply|jobs-listings)@/i.test(from)&&alertSender.test(from)||/\b(?:job alert|new openings|jobs? you (?:might|may) like|new jobs? (?:for you|matching|at)|new matches? for your saved search|recommended jobs|jobs? matching your profile)\b/i.test(subject)
const supported=[
  ['naukri.com','Naukri'],['hirist.com','Hirist'],['instahyre.com','Instahyre'],['iimjobs.com','IIM Jobs'],['foundit.in','Foundit'],
  ['myworkdayjobs.com','Workday'],['greenhouse.io','Greenhouse'],['ashbyhq.com','Ashby'],['smartrecruiters.com','SmartRecruiters'],['linkedin.com','LinkedIn'],['indeed.com','Indeed'],['glassdoor.co.in','Glassdoor'],['glassdoor.com','Glassdoor'],['cutshort.io','Cutshort'],['wellfound.com','Wellfound']
]
function classifyLink(value){
  let url
  try {url=new URL(value)}catch{return null}
  if(url.protocol!=='https:' || url.username || url.password || url.port)return null
  const provider=supported.find(([domain])=>url.hostname===domain||url.hostname.endsWith('.'+domain))?.[1]
  if(!provider)return null
  const home=applicationTarget(url)
  if(home)return {provider,url:home.url,labelId:home.site}
  if(provider==='LinkedIn'){
    // The email link carries your address and tracking codes. Keep only the job.
    const id=url.pathname.match(/^\/(?:comm\/)?jobs\/view\/(?:[^/]*-)?(\d{6,})\/?$/)?.[1]
    return id?{provider,url:'https://www.linkedin.com/jobs/view/'+id+'/'}:null
  }
  if(provider==='Naukri' || provider==='Ashby' || provider==='Workday')return null
  if(!/(?:\/job(?:s|-details|-search|-listing)?[/-]|\/viewjob(?:\/|$)|\/internship\/detail\/|\/apply\/)/i.test(url.pathname) && !['gh_jid','jk','jobId'].some(k=>url.searchParams.has(k)))return null
  url.hash=''
  for(const name of [...url.searchParams.keys()]) if(/^utm_|^(?:ref|src|source|trackingId)$/i.test(name))url.searchParams.delete(name)
  return {provider,url:url.href}
}
export function alertLinks(html,text){
  const items=new Map()
  let current
  function add(href,label){
    const result=classifyLink(href)
    if(!result || (items.has(result.url)&&!label))return
    const title=String(label||'').replace(/\s+/g,' ').trim().slice(0,180)
    items.set(result.url,{...result,title:title.length<4||/^(?:view job|apply(?: now)?|view details|see job|job details)$/i.test(title)?'':title})
  }
  const parser=new Parser({
    onopentag(tag,attrs){if(tag==='a')current={href:attrs.href,label:''}},
    ontext(text){if(current)current.label+=text},
    onclosetag(tag){if(tag==='a'&&current){add(current.href,current.label);current=undefined}}
  },{decodeEntities:true})
  parser.end(String(html||'').slice(0,200000))
  for(const match of String(text||'').slice(0,70000).matchAll(/https:\/\/[^\s<>“”"']+/g))add(match[0].replace(/[).,;\]]+$/,''))
  return [...items.values()].slice(0,35)
}

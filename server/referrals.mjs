import { strip, hasTerm, split } from './jobs.mjs'
import { isOwner } from './person.mjs'
export const referralSearchReady=()=>isOwner()&&Boolean(process.env.BRAVE_SEARCH_API_KEY)
export async function findReferrals(company, profile, jobTitle='') {
  if(!referralSearchReady()) throw Error('Add a Brave Search API key to use in-app public profile discovery.')
  const target=company.replace(/["\n\r]/g,'').trim().slice(0,100)
  if(!target)throw Error('Enter the employer you want to search.')
  const ties=[profile.company,profile.city,...split(profile.education).slice(0,2)].filter(v=>v?.length>2&&v.length<75)
  const hints=[jobTitle.replace(/["\n\r]/g,'').slice(0,70),'recruiter OR hiring OR talent',...ties.slice(0,2)].filter(Boolean).slice(0,4)
  const tasks=await Promise.allSettled(hints.map(async hint=>{
    const search=new URL('https://api.search.brave.com/res/v1/web/search')
    search.search=new URLSearchParams({q:'site:linkedin.com/in/ "'+target+'" '+hint,count:'10',country:'IN',text_decorations:'false'})
    const res=await fetch(search,{headers:{'X-Subscription-Token':process.env.BRAVE_SEARCH_API_KEY,Accept:'application/json'},signal:AbortSignal.timeout(13000)})
    if(!res.ok)throw Error('Public profile search returned HTTP '+res.status+'.')
    return (await res.json()).web?.results || []
  }))
  if(tasks.every(t=>t.status==='rejected'))throw tasks[0].reason
  const people=new Map()
  for(const result of tasks.filter(t=>t.status==='fulfilled').flatMap(t=>t.value)){
    let url
    try{url=new URL(result.url)}catch{continue}
    if(url.protocol!=='https:' || !['linkedin.com','www.linkedin.com','in.linkedin.com'].includes(url.hostname)||!/^\/in\/[a-z0-9%-]+\/?$/i.test(url.pathname))continue
    const description=strip(result.description||'').slice(0,500)
    const title=strip(result.title||'').slice(0,150)
    if(!hasTerm(title+' '+description,target))continue
    const [name,...line]=title.split(/\s[-|–]\s/)
    if(!name || name.length>75)continue
    const connections=ties.filter(v=>hasTerm(title+' '+description,v))
    const role=line.join(' · ').replace(/LinkedIn(?: India)?$/i,'').trim().replace(/·\s*$/,'')
    const rank=connections.length*5+(/recruit|hiring|talent/i.test(role+' '+description)?2:0)
    const profileUrl='https://www.linkedin.com'+url.pathname.replace(/\/$/,'')
    people.set(profileUrl,{name,company:target,role,description,rank,connection:connections[0]||'',url:profileUrl})
  }
  return [...people.values()].sort((a,b)=>b.rank-a.rank).slice(0,10)
}

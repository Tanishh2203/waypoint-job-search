// Every board keeps a list of the jobs you applied to, also the ones you applied
// to by hand. Each entry names its job by ID, so it can never be mistaken for
// another posting with the same title.
export const appliedPages={
  naukri:'https://www.naukri.com/myapply/historypage',
  foundit:'https://www.foundit.in/seeker/dashboard?activeTab=applied',
  instahyre:'https://www.instahyre.com/candidate/opportunities/?matching=true&status=1',
  hirist:'https://www.hirist.com/applied-jobs',
  iimjobs:'https://www.iimjobs.com/applied-jobs'
}

// Runs in the page's own world, because most of these pages keep the job IDs in
// their own objects and not in a link. It only reads, and never clicks.
// It is sent to the page as text, so it can use nothing from outside itself.
//
// limit   how many entries to read; Naukri shows ten at a time
// wanted  stop as soon as the job with this ID is found
// time    how long this may take, in milliseconds
export async function readAppliedJobs({board,limit=40,wanted='',time=30000}){
  const end=Date.now()+time
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const clean=(value,max=180)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max)
  const slug=value=>clean(value).toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,90).replace(/^-|-$/g,'')||'job'
  const iso=value=>{const date=new Date(value);return Number.isFinite(date.getTime())&&date.getTime()>0?date.toISOString():''}
  const ago=text=>{
    if(/\bjust now\b/i.test(text))return iso(Date.now())
    const [,count,unit]=String(text).match(/\b(\d+|an?|few)\+?\s+(second|minute|hour|day|week|month)s?\s+ago\b/i)||[]
    return unit?iso(Date.now()-(Number(count)||1)*{second:1e3,minute:6e4,hour:36e5,day:864e5,week:6048e5,month:2592e6}[unit.toLowerCase()]):''
  }
  // Text of a hidden part has no line breaks, so "…Models" and "Application sent"
  // would run together. Put a space between all pieces of text.
  const words=(el,max)=>{
    const parts=[],walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    while(walker.nextNode())if(!/^(?:SCRIPT|STYLE)$/.test(walker.currentNode.parentElement?.tagName))parts.push(walker.currentNode.data)
    return clean(parts.join(' '),max)
  }
  const indiaTime=value=>/^\d{4}-\d\d-\d\d \d\d:\d\d(?::\d\d)?/.test(value||'')?iso(value.slice(0,19).replace(' ','T')+'+05:30'):''
  const places=value=>clean([value].flat().map(item=>typeof item==='string'?item:item?.name||item?.label||'').filter(Boolean).join(', '),130)
  // The React component above an element that was given these properties.
  const above=(el,names,steps)=>{
    const name=Object.getOwnPropertyNames(el).find(key=>/^__react(?:InternalInstance|Fiber)\$/.test(key))
    for(let node=name&&el[name],i=0;node&&i<steps;i++,node=node.return){
      const props=node.memoizedProps
      if(props&&typeof props==='object'&&names.every(key=>props[key]))return props
    }
    return null
  }
  const address=value=>{try{const url=new URL(value,location.origin);return url.origin===location.origin?url.origin+url.pathname:''}catch{return ''}}
  const infoEdge=()=>[...document.body.querySelectorAll('*')].filter(el=>!el.children.length&&el.textContent.trim()).flatMap(el=>{
    const props=above(el,['jobDetail','applicationDate'],32),job=props?.jobDetail
    if(!job||!/^\d{4,20}$/.test(job.id))return []
    return [{id:String(job.id),url:address(job.jobUrl),title:clean(job.title).replace(/\s*\(\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?\s*(?:yrs?|years?)\)$/i,''),
      company:clean(props.recruiterDetail?.organisationName,130),location:places(job.location),at:iso(Number(props.applicationDate)||props.applicationDate),external:false,seen:''}]
  })
  const readers={
    naukri:()=>[...document.querySelectorAll('.jdTupleContainer')].flatMap(el=>{
      const job=above(el,['applyDetails'],8)?.applyDetails
      if(!/^\d{10,20}$/.test(job?.jobId))return []
      const steps=(Array.isArray(job.status)?job.status:[]).map(step=>[clean(step?.statusValue,40),step?.dateTime])
      const named=name=>steps.find(([value])=>value===name)
      const sent=named('Applied')||named('Application Sent')
      // Naukri also lists a job once you opened the employer's own website.
      return [{id:String(job.jobId),url:'https://www.naukri.com/job-listings-'+slug(job.jobTitle+' '+job.company)+'-'+job.jobId,title:clean(job.jobTitle),company:clean(job.company,130),
        location:places(job.location),at:indiaTime(sent?.[1]||job.jobActivityDate),external:job.isCrawled===true,seen:(named('Resume Viewed')||named('Application Viewed'))?.[0]||''}]
    }),
    foundit:()=>[...document.querySelectorAll('a[href*="/job/"]')].flatMap(link=>{
      const id=link.pathname.match(/^\/job\/[a-z0-9-]+-(\d{4,20})\/?$/i)?.[1]
      if(!id)return []
      let card=link
      const jobs=node=>new Set([...node.querySelectorAll('a[href*="/job/"]')].map(item=>item.pathname)).size
      while(card.parentElement&&card.parentElement!==document.body&&jobs(card.parentElement)===1)card=card.parentElement
      const text=words(card,1500)
      const external=/\bposted on (?:the |an )?external (?:site|website)\b/i.test(text)
      const status=text.match(/\bapplication sent\b(?: just now| (?:\d+|an?|few)\+? \w+ ago)?/i)?.[0]
      if(!external&&!status)return []
      return [{id,url:address(link.href),title:clean(link.textContent),company:clean(card.querySelector('.jobCardCompany')?.textContent,130),location:clean(card.querySelector('.jobCardLocation')?.textContent,130),
        at:ago(text.match(/\bapplied (?:just now|(?:\d+|an?|few)\+? \w+ ago)/i)?.[0]||status),external,seen:''}]
    }),
    instahyre:()=>[...document.querySelectorAll('.employer-job-name')].flatMap(el=>{
      const row=window.angular?.element(el).scope()?.opp,job=row?.job
      if(row?.interview_status!==1||!/^\d{3,20}$/.test(job?.id))return []
      return [{id:String(job.id),url:address(job.opportunity_url),title:clean(job.title),company:clean(job.hiring_company_name||row.employer?.company_name,130),location:places(job.locations),at:iso(row.reviewed_at),external:false,seen:''}]
    }),
    hirist:infoEdge,iimjobs:infoEdge
  }
  const read=()=>[...new Map(readers[board]().filter(row=>row.url&&row.title).map(row=>[row.id,row])).values()].slice(0,limit)
  const text=()=>document.body?.innerText||''
  const signedOut=()=>/\/(?:n?login|signin|sign-in)\b/i.test(location.pathname)||[...document.querySelectorAll('input[type=password]')].some(el=>el.getClientRects().length)
  let rows=[]
  // The list arrives after the page. An empty list says so in words.
  for(const start=Date.now();Date.now()-start<Math.min(12000,time);await pause(400)){
    rows=read()
    if(rows.length||signedOut()||/\bno (?:applied jobs|applications?)\b|\b(?:have ?n['’]t|not) applied\b/i.test(text()))break
    if(Date.now()-start>3000&&document.readyState==='complete'&&text().trim().length<40)break
  }
  if(!rows.length)return {rows,signedOut:signedOut()}
  const found=()=>Boolean(wanted)&&rows.some(row=>row.id===wanted)
  // Naukri asks for the next ten when the end of the list comes into view. That
  // never happens in a background tab, so use the page's own function for it.
  while(board==='naukri'&&rows.length<limit&&!found()&&Date.now()<end-2500){
    const link=document.querySelector('.loadMoreLnk'),before=rows.length
    const more=link&&above(link,['loadMore'],10)?.loadMore
    if(typeof more!=='function')break
    more()
    for(let tick=0;tick<12&&rows.length===before;tick++){await pause(400);rows=read()}
    if(rows.length===before)break
  }
  return {rows,signedOut:false}
}

// Naukri writes "Applied" on a posting as soon as you opened the employer's own
// website. Its page data still says where that job takes applications. Runs in
// the page's own world as well.
export async function opensCompanySite(jobId){
  for(let tick=0;tick<16;tick++,await new Promise(resolve=>setTimeout(resolve,250)))for(const el of document.querySelectorAll('.already-applied,#apply-button,#company-site-button,[class*="apply-button-container"]')){
    const name=Object.getOwnPropertyNames(el).find(key=>/^__react(?:InternalInstance|Fiber)\$/.test(key))
    for(let node=name&&el[name],i=0;node&&i<20;i++,node=node.return){
      const job=node.memoizedProps?.jobDetails
      if(job&&String(job.jobId)===jobId)return Boolean(job.applyRedirectUrl)
    }
  }
  return false
}

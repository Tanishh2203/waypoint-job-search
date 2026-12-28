export async function readBoardPage(expectedUrl,waitForResults=false){
function captureBoardPage(expectedUrl){
  if(expectedUrl&&location.href!==expectedUrl)return null
  const visible=element=>!!element?.getClientRects().length && !element.closest('[hidden],[aria-hidden=true]')
  const trim=(text,max=180)=>String(text||'').trim().replace(/\s+/g,' ').slice(0,max)
  function field(node,selectors,max=180){
    for(const selector of selectors){
      const element=node.querySelector(selector)
      if(visible(element)){
        const value=String(element.textContent||'').trim().replace(/\s+/g,' ').slice(0,max)
        if(value)return value
      }
    }
    return ''
  }
  // Boards write "2 hours ago", "an hour ago", "Few hours ago", "3+ weeks ago"
  // and "Just now" for the same kind of label.
  const agePattern=/\b(?:posted\s*:?\s*)((?:(?:\d+\+?|an?|few)\s+)?(?:minutes?|hours?|days?|weeks?|months?)\s+ago|just now|today|yesterday)\b/i
  // A results page can repeat one card layout many times. Climb from a job
  // link while the container still describes only that posting.
  function cardOf(link,path){
    const postings=node=>new Set([...node.querySelectorAll('a[href*="'+path+'"]')].map(item=>item.pathname)).size
    let card=link
    for(let depth=0;depth<14&&card.parentElement&&card.parentElement!==page&&card.parentElement!==document.body&&postings(card.parentElement)===1;depth++)card=card.parentElement
    return card
  }
  // Hirist and IIM Jobs publish "Company - Job title". Confidential employers
  // leave the company out, so a role name in front belongs to the title.
  function employerAndTitle(header){
    const split=header.match(/^(.+?)\s+-\s+(.+)$/)
    if(!split)return null
    if(/\b(?:engineer|developer|manager|consultant|scientist|architect|analyst|lead|head|director|specialist|associate|intern|researcher|executive|officer)\b/i.test(split[1]))return {company:'Company not listed',title:trim(header)}
    return {company:trim(split[1]),title:trim(split[2])}
  }
  // Summaries place salary before and employer ratings after the city.
  const place=text=>trim(String(text||'').replace(/^\s*[.·-]?\s*(?:(?:rupee|₹)\s*)?\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?\s*(?:lpa|lakhs?)\b/i,'').replace(/\s+\d(?:\.\d)?\s+\d[\d,]*\+?\s+reviews?\b.*$/i,''))
  const companyFields=['[itemprop=hiringOrganization] [itemprop=name]','[data-testid="company-name"]','.comp-name','.jobTuple .companyInfo button.subTitle','.company-name','.companyName','[class*="companyName"]','[class*="company-name"]','[class*="employer-name"]']
  const locationFields=['[itemprop=addressLocality]','[data-testid="job-location"]','.locWdth','.jobTuple li.location','.job-location','[class*="locationName"]','[class*="jobLocation"]']
  function publication(node){
    const date=node.querySelector('[itemprop=datePosted], [class*="postedDate"] time[datetime], [class*="posted-date"] time[datetime]')
    const meta=date?.getAttribute('itemprop')==='datePosted'?date.getAttribute('content'):''
    const age=field(node,['[data-testid=posted-date]','[data-testid=job-posted-date]','[class*="postedDate"]','[class*="posted-date"]','[class*="job-post-date"]','.job-post-day','.jobTuple .type.plcHolder','.job-posted'])
    return {date:meta||date?.getAttribute('datetime')||'',age}
  }
  const page=document.querySelector('main,[role=main]')||document.body
  const links=Array.from(page.querySelectorAll('a[href]')).filter(visible).slice(0,300).map(link=>{
    const card=link.closest('[itemtype*="JobPosting"],article,[data-jobid],[data-job-id],[data-automation-id*="job"],.cust-job-tuple,.jobTuple,[class*="jobTuple"]:not([class*="jobTupleHeader"]),[class*="job-tuple"],[class*="srp-jobtuple"],[class*="job-card"],[class*="jobCard"]')
    const href=link.href
    const iimJob=/^https?:\/\/(?:www\.)?iimjobs\.com\/j\//i.test(href)
    const boardCard=card||(iimJob?link:null)
    const heading=link.querySelector('h1,h2,h3,h4,[class*="job-title"],[class*="jobTitle"],[data-testid*="title"]')
    let title=trim(link.getAttribute('title')||heading?.textContent||link.textContent)
    let company=boardCard?field(boardCard,companyFields):''
    let location=boardCard?field(boardCard,locationFields):''
    let age='',years=''
    if(iimJob){
      // IIM Jobs exposes its feed cards as a single linked block, with the
      // company, role, experience, location and posted age in its accessible
      // label instead of separate semantic fields.
      const text=String(link.getAttribute('aria-label')||link.innerText||link.textContent).replace(/\s+/g,' ').trim()
      const roleText=text.replace(/^logo[_-]?\d+\s*/i,'').replace(/\s+/g,' ').trim()
      const exp=roleText.match(/\b\d{1,2}\s*[-–]\s*\d{1,2}\s*yrs?\b/i)
      const posted=roleText.match(agePattern)
      const boundary=[exp?.index,posted?.index].filter(Number.isInteger).reduce((a,b)=>Math.min(a,b),roleText.length)
      const header=roleText.slice(0,boundary).replace(/\bpremium_icon\b/ig,'').trim()
      if(!heading)title=header
      const parsed=employerAndTitle(header)
      if(parsed){
        company=company||parsed.company
        if(!heading||title===trim(header))title=parsed.title
      }
      if(exp){years=exp[0].replace(/\s*yrs?$/i,'').replace(/[–]/g,'-').replace(/\s*-\s*/,'-').trim()+' years';const start=exp.index+exp[0].length;const end=posted?.index??roleText.length;location=location||place(roleText.slice(start,end).replace(/^\s*[.·-]\s*/, '').replace(/\s+(?:rupee|₹|\d{1,3}(?:,\d{3})*\s*(?:lpa|lakhs?)).*$/i,''))}
      age=posted?.[1]||''
    }
    return {url:href,title,company,location,...(boardCard?{
      ...publication(boardCard),age:age||publication(boardCard).age||field(boardCard,['[data-testid=posted-date]','[data-testid=job-posted-date]','[class*="postedDate"]','[class*="posted-date"]','[class*="job-post-day"]']),years:years||field(boardCard,['.expwdth','.jobTuple li.experience','[class*="experience"]']),salary:field(boardCard,['.sal-wrap','.jobTuple li.salary','[class*="salary"]']),
      description:iimJob?String(link.getAttribute('aria-label')||link.innerText||'').slice(0,900):[
        field(boardCard,['.job-desc','.job-description','[class*="description"]'],900),
        // The visible summary is cut short, so keep the board's skill tags too.
        [...boardCard.querySelectorAll('ul[class*="tags"] li')].filter(visible).map(item=>trim(item.textContent,60)).filter(Boolean).slice(0,20).join(', ')
      ].filter(Boolean).join(' · Skills: ').slice(0,1300)
    }:{})}
  })
  // Instahyre's recommendation cards are click targets without job URLs.
  // Their stable job ID is present on the skills list; use it to construct
  // the board's public job route rather than silently dropping every card.
  const instahyreRows=/^www\.instahyre\.com$/i.test(location.hostname)?[...page.querySelectorAll('#employer-profile-opportunity')].filter(visible).flatMap(item=>{
    let card=item
    for(let depth=0;depth<5&&card&&!card.querySelector('[id^="job-skills-"]');depth++)card=card.parentElement
    if(!card)return []
    const id=card.querySelector('[id^="job-skills-"]')?.id.match(/job-skills-(\d+)/)?.[1]
    const heading=card.querySelector('h1,h2,h3,h4,[class*="job-title"],[class*="jobTitle"]')
    const fullTitle=trim(heading?.textContent||'')
    const split=fullTitle.match(/^(.+?)\s+-\s+(.+)$/)
    if(!id||!split)return []
    const title=trim(split[2]),company=trim(split[1])
    const text=String(card.innerText||card.textContent).replace(/\s+/g,' ')
    const location=field(card,locationFields)||trim(card.querySelector('[class*="location"]')?.textContent||'')||[...card.querySelectorAll('p,span,div')].map(node=>trim(node.textContent)).find(value=>/\b(?:Bangalore|Bengaluru|Mumbai|Gurgaon|Gurugram|Delhi|Noida|Hyderabad|Pune|Chennai|Kolkata|Ahmedabad|Jaipur|Kochi|Remote|Work From Home)\b/i.test(value)&&value.length<120)||''
    const slug=(title+' at '+company+' '+location).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120)
    const age=text.match(/\b((?:(?:\d+\+?|an?|few)\s+)?(?:minutes?|hours?|days?|weeks?|months?)\s+ago|just now|today|yesterday)\b/i)?.[1]||''
    const summary=[...card.querySelectorAll('p,[class*="description"]')].map(node=>trim(node.textContent)).find(value=>value&&value!==fullTitle&&value.length>45)||''
    const skills=[...card.querySelectorAll('[id^="job-skills-"] li')].map(node=>trim(node.textContent))
    const description=[summary,...skills].filter(Boolean).join(' · ').slice(0,900)
    const years=text.match(/\b\d{1,2}\s*[-–]\s*\d{1,2}\s*(?:years?|yrs?)\b/i)?.[0]||''
    return [{years,url:'https://www.instahyre.com/job-'+id+'-'+slug+'/',title,company,location,age,description}]
  }):[]
  // Foundit's results render the job and employer as separate links within
  // each result card. The generic card selectors do not match every layout,
  // so pair each /job/ link with its nearby employer /search/ link.
  const founditRows=/^(?:www\.)?foundit\.in$/i.test(location.hostname)?[...page.querySelectorAll('a[href*="/job/"]')].filter(visible).slice(0,300).flatMap(link=>{
    // The title and employer share a small header. Age, experience, location
    // and skills live outside it, so read the complete result card.
    const card=cardOf(link,'/job/')
    const employer=card.querySelector('.jobCardCompany a[href],a[href*="/search/"]')
    const company=trim(employer?.textContent||'')
    const title=trim(link.querySelector('h1,h2,h3,h4')?.textContent||link.getAttribute('aria-label')||link.textContent)
    if(!title||!company||employer===link)return []
    const text=String(card.innerText||card.textContent||'').replace(/\s+/g,' ').trim()
    const age=text.match(agePattern)?.[1]||''
    const years=text.match(/(?:^|\D)(\d{1,2}\s*(?:-|–|to)\s*\d{1,2}\s*(?:years?|yrs?)(?=[A-Z]|\W|$))/i)?.[1]?.replace(/\s*(?:-|–|to)\s*/i,'-').replace(/\s*(?:yrs?|years?)(?=[A-Z]|\W|$)/i,' years')||''
    const location=field(card,['.jobCardLocation','[class*="location"]','[class*="Location"]','[data-testid*="location"]'])||
      text.match(/\b(?:Bengaluru|Bangalore|Hyderabad|Secunderabad|Pune|Gurugram|Gurgaon|Chennai|Mumbai|Delhi|Noida|Kolkata|Ahmedabad|Coimbatore|Remote)(?:\s*\/\s*[A-Za-z ]+)?(?:,\s*India)?\b/i)?.[0]||''
    const description=field(card,['[class*="description"]','[class*="Description"]','[class*="skills__content"]','[class*="skills"]','[class*="Skills"]'],900)||text.slice(0,900)
    return [{url:link.href,title,company,location,age,years,description}]
  }):[]
  // Hirist publishes whole job summaries as a single /j/ link. Recover the
  // company, title and feed metadata from that visible summary.
  const hiristRows=/^(?:www\.)?hirist\.com$/i.test(location.hostname)?[...page.querySelectorAll('a[href*="/j/"]')].filter(visible).slice(0,300).flatMap(link=>{
    const text=String(link.getAttribute('aria-label')||link.innerText||link.textContent||'').replace(/\s+/g,' ').trim()
    const summary=text.replace(/^logo[_-]?\d+\s*/i,'').replace(/\bpremium_icon\b/ig,'').replace(/\bstar-icon\b/ig,'').replace(/\s+/g,' ').trim()
    const exp=summary.match(/\b\d{1,2}\s*(?:-|–|to)\s*\d{1,2}\s*(?:yrs?|years?)\b/i)
    if(!exp)return []
    const header=summary.slice(0,exp.index).trim()
    const parsed=employerAndTitle(header)
    if(!parsed)return []
    const posted=summary.match(agePattern)
    const stop=posted?.index??summary.length
    const age=posted?.[1]||''
    const lines=String(link.innerText||'').split(/\n+/).map(line=>line.trim()).filter(Boolean)
    const experienceLine=lines.findIndex(line=>line.includes(exp[0]))
    const city=experienceLine<0?'':lines.slice(experienceLine+1).find(line=>!/(?:\bLPA\b|lakhs?|₹|^posted\b)/i.test(line))
    const location=city||summary.slice(exp.index+exp[0].length,stop).replace(/\brupee\s*[\d.,-]+\s*(?:lpa|lakhs?).*$/i,'').replace(/\b(?:premium_icon|star-icon)\b.*$/i,'').trim()
    const years=exp[0].replace(/\s*(?:-|–|to)\s*/i,'-').replace(/\s*yrs?\b/i,' years')
    return [{url:link.href,...parsed,location:place(location),age,years,description:trim(summary,900)}]
  }):[]
  const head=page.querySelector('h1')
  const wrapper=head?.closest('[itemtype*="JobPosting"],[class*="job-header"],[class*="jobHeader"],[class*="jd-header"],[class*="jdHeader"]')||page
  // The board's own result count, for example "Machine Learning Jobs, 494 Job
  // Vacancies". It shows how much of a search this page covers.
  const total=Number(document.title.replace(/^page[\s-]*\d+\s*(?:-|for)?\s*/i,'').match(/(?:^|[\s,])(\d[\d,]*)\s+(?:[a-z][\w/+.-]*\s+){0,6}?jobs?\b/i)?.[1].replaceAll(',','')||0)
  return {
    total,
    scripts:[...document.querySelectorAll('script[type="application/ld+json"]')].slice(0,12).map(node=>node.textContent.slice(0,180000)),
    links:[...instahyreRows,...founditRows,...hiristRows,...links],heading:visible(head)?head.textContent:'',...publication(wrapper),
    company:field(wrapper,companyFields),location:field(wrapper,locationFields),
    description:document.querySelector('meta[name=description]')?.content||'',
    closed:/^(?:job not found|job unavailable|this job has expired|page not found)$/i.test(trim(head?.textContent)) ||
      /(?:this job is no longer accepting applications|this job is no longer available|this job has expired)/i.test((page.innerText||'').slice(0,8000)),
    blocked:[...document.querySelectorAll('iframe')].some(element=>visible(element)&&/captcha|challenge|turnstile/i.test(element.title||element.src||'')) ||
      /^access denied|^forbidden|^verify you are human|^just a moment/i.test(trim(document.title)) ||
      /^(?:please )?verify (?:that )?you are human/im.test((page.innerText||'').slice(0,1200)),
    // The board refuses the browser. There is nothing for the user to complete.
    denied:/^access denied|^(?:403 )?forbidden/i.test(trim(document.title)),
    signIn:!!document.querySelector('input[autocomplete=one-time-code]')||[...document.querySelectorAll('input[type=password]')].some(visible)
  }
}

// Naukri's personalized recommendations are split into separate tabs. Capture
// each visible section through the signed-in profile, then restore the tab the
// user had selected. This reads listings only; it never clicks Apply or Save.
  // A signed-in SPA can redirect to ?matching=true and render the cards
  // after Chrome has already reported the document as complete.
  if(waitForResults){
    const selector={
      instahyre:'#employer-profile-opportunity',foundit:'a[href*="/job/"]',
      hirist:'a[href*="/j/"]',iimjobs:'a[href*="/j/"]',naukri:'a[href*="/job-listings-"]'
    }[location.hostname.replace(/^www\./,'').split('.')[0]]
    // Wait for the first cards, then until their number stops growing.
    const deadline=Date.now()+9000
    for(let last=0,steady=0;selector&&steady<2&&Date.now()<deadline;){
      const count=document.querySelectorAll(selector).length
      steady=count&&count===last?steady+1:0
      last=count
      if(!count&&(/no results? found|no jobs found/i.test(document.body?.innerText||'')||/^access denied/i.test(document.title)))break
      await new Promise(resolve=>setTimeout(resolve,400))
    }
    if(expectedUrl&&location.href!==expectedUrl){
      const previous=new URL(expectedUrl)
      if(previous.origin!==location.origin||previous.pathname!==location.pathname)return null
      expectedUrl=location.href
    }
  }
  const initial=captureBoardPage(expectedUrl)
  if(!initial||!/^www\.naukri\.com$/i.test(location.hostname)||!/^\/mnjuser\/recommendedjobs\/?$/i.test(location.pathname))return initial
  const tabs=[...document.querySelectorAll('[role="tab"]')].filter(element=>element.getClientRects().length&&!element.closest('[hidden],[aria-hidden=true]'))
  if(tabs.length<2)return initial
  const selected=tabs.find(element=>element.getAttribute('aria-selected')==='true')||tabs[0]
  const scrollY=window.scrollY
  const snapshots=[initial]
  const postings=()=>[...document.querySelectorAll('a[href*="/job-listings-"]')].map(link=>link.pathname).join()
  for(const tab of tabs){
    if(tab===selected)continue
    const before=postings()
    tab.click()
    for(let tick=0;tick<8;tick++){
      await new Promise(resolve=>setTimeout(resolve,250))
      if(postings()!==before)break
    }
    const snapshot=captureBoardPage(expectedUrl)
    if(snapshot)snapshots.push(snapshot)
  }
  if(selected&&selected.getClientRects().length){selected.click();await new Promise(resolve=>setTimeout(resolve,250))}
  window.scrollTo(0,scrollY)
  const links=new Map()
  for(const snapshot of snapshots)for(const row of snapshot.links){
    const prior=links.get(row.url)
    if(!prior)links.set(row.url,row)
    else for(const [key,value] of Object.entries(row))if(value&&!prior[key])prior[key]=value
  }
  const scripts=[...new Set(snapshots.flatMap(snapshot=>snapshot.scripts))]
  return {...initial,links:[...links.values()].slice(0,300),scripts:scripts.slice(0,16),sections:snapshots.map(snapshot=>snapshot.heading).filter(Boolean)}
}

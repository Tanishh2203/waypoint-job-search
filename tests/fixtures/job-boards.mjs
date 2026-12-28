// Small stand-ins for the five job boards, each with one job to find. Hirist
// also takes an application and confirms it on the page.
export const role='Digital Marketing Manager'
export const company=name=>'Example '+name
export const boards={
  naukri:{name:'Naukri',job:'/job-listings-digital-marketing-manager-example-pune-2-to-5-years-121226000911'},
  foundit:{name:'Foundit',job:'/job/digital-marketing-manager-example-44900298'},
  instahyre:{name:'Instahyre',job:'/job-12345-digital-marketing-manager/'},
  hirist:{name:'Hirist',job:'/j/digital-marketing-manager-1555555'},
  iimjobs:{name:'IIM Jobs',job:'/j/digital-marketing-manager-1777700'}
}
export function jobBoards(){
  const seen={visited:[],applied:0}
  function boardPage(id,{pathname,searchParams}){
    const {name,job}=boards[id]
    if(pathname==='/favicon.ico')return
    if(pathname==='/note'){seen.applied++;return 'ok'}
    // Hirist's posting takes the application and announces it on the page.
    if(pathname===job)return `<title>${role} - ${company(name)}</title><div><div><h1>${role}</h1><p>${company(name)}</p></div><div>${seen.applied?'<button disabled>Applied</button>':'<button id="apply">Apply</button>'}</div></div><h2>Job Description</h2><p>SEO and Google Ads.</p>
    <script>document.querySelector('#apply')?.addEventListener('click',()=>requestAnimationFrame(async()=>{await fetch('/note');history.pushState({},'','/job/applied?jobId='+location.pathname.match(/\\d+$/)[0]);document.body.innerHTML='<p>Your application has been submitted successfully!</p>'}))</script>`
    // Nobody is signed in to the lists of sent applications, so they end quickly.
    if(pathname==='/login')return '<h1>Sign in</h1>'
    if(/historypage|dashboard|applied/.test(pathname)||searchParams.get('status')==='1')return {status:302,headers:{Location:'/login'}}
    seen.visited.push(id+pathname)
    if(id==='hirist'||id==='iimjobs')return `<main><h1>Jobs</h1><a href="${job}">${company(name)} - ${role}<br>2 - 5 yrs<br>Pune<br>Posted today<br>SEO, Google Ads</a></main>`
    if(id==='foundit')return `<main><h1>Jobs</h1><div><div><a href="${job}"><h3>${role}</h3></a><a href="/search/example-jobs">${company(name)}</a></div><p>2-5 years</p><p class="location">Pune</p><p>Posted 2 hours ago</p><p class="skills">SEO, Google Ads</p></div></main>`
    if(id==='instahyre')return `<main><h1>Jobs</h1><div><div id="employer-profile-opportunity"><h2>${company(name)} - ${role}</h2><p class="location">Pune</p><p>2-5 years</p><p>Posted today</p></div><ul id="job-skills-12345"><li>SEO</li><li>Google Ads</li></ul></div></main>`
    return `<main><h1>Jobs</h1><article class="jobTuple"><a href="${job}">${role}</a><div class="companyInfo"><button class="subTitle">${company(name)}</button></div><span class="locWdth">Pune</span><span class="expwdth">2-5 Yrs</span><p class="job-desc">SEO and Google Ads.</p><span class="job-post-day">Today</span></article></main>`
  }
  const answer=url=>{
    const id=Object.keys(boards).find(id=>url.hostname==='www.'+(id==='foundit'?'foundit.in':id+'.com'))
    return id&&boardPage(id,url)
  }
  return {seen,answer}
}
// Passes a request on to the real engine, which runs on another port here. An
// open page can still ask when the engine has stopped. That is no error of the
// test that runs next.
export async function passOn(port,url,body,request,change={}){
  const {host:_host,connection:_connection,'content-length':_length,'accept-encoding':_encoding,...headers}=request.headers
  const reply=await fetch('http://127.0.0.1:'+port+url.pathname+url.search,{method:request.method,headers:{...headers,...change},body:body||undefined}).catch(()=>null)
  if(!reply)return {status:502}
  const {'content-encoding':_packed,'content-length':_size,'transfer-encoding':_chunks,connection:_kept,...sent}=Object.fromEntries(reply.headers)
  return {status:reply.status,headers:sent,body:Buffer.from(await reply.arrayBuffer().catch(()=>new ArrayBuffer(0)))}
}

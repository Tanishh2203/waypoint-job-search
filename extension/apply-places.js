// Naukri and Foundit also list jobs that the employer only takes applications
// for on its own website. Their cards do not always say so, but the data that
// the page was drawn from does. Chrome keeps that data away from an extension's
// own scripts, so this runs in the page itself. It reads and changes nothing.
// "start" also follows sections that open later. "finish" returns what was
// seen: the number of each job, and true when it goes to the employer's site.
export function applyPlaces(step){
  const key='waypointApplyPlaces',board=location.hostname.replace(/^www\./,'')
  function naukri(found){
    for(const card of document.querySelectorAll('[data-job-id]')){
      const id=card.getAttribute('data-job-id')
      if(!/^\d{6,20}$/.test(id)||id in found)continue
      let node=card[Object.keys(card).find(name=>/^__react(?:Fiber|InternalInstance)\$/.test(name))]
      search:for(let depth=0;node&&depth<14;depth++,node=node.return){
        const props=node.memoizedProps
        if(props&&typeof props==='object')for(const value of Object.values(props)){
          if(value&&typeof value==='object'&&String(value.jobId)===id&&typeof value.companyApplyJob==='boolean'){
            found[id]=value.companyApplyJob
            break search
          }
        }
      }
    }
  }
  // Foundit gives a link to the employer with each job that it only passes on.
  function foundit(found){
    for(const script of document.scripts){
      if(!script.textContent.includes('jdUrl'))continue
      const data=script.textContent.replace(/\\/g,'')
      for(const match of data.matchAll(/"jdUrl":"[^"]*-(\d{6,20})"/g)){
        const edge=(step,open,close)=>{
          let at=match.index,depth=0
          for(let count=0;count<9000&&at>=0&&at<data.length;count++,at+=step){
            if(data[at]===open)depth++
            else if(data[at]===close&&!depth--)return at
          }
          return -1
        }
        const from=edge(-1,'}','{'),to=edge(1,'{','}')
        if(from>=0&&to>=0)found[match[1]]=/"redirectUrl":"http/.test(data.slice(from,to))
      }
    }
  }
  const read=found=>{try{if(board==='naukri.com')naukri(found);else if(board==='foundit.in')foundit(found)}catch{}return found}
  const earlier=window[key]
  earlier?.watch.disconnect()
  delete window[key]
  const found=read(earlier?.found||{})
  if(step==='start'&&board==='naukri.com'){
    const watch=new MutationObserver(()=>read(found))
    watch.observe(document.documentElement,{childList:true,subtree:true})
    Object.defineProperty(window,key,{value:{found,watch},configurable:true})
  }
  return found
}
// Adds the answer to the jobs that were read from the same page.
export function markPlaces(page,found){
  for(const row of page?.links||[]){
    const id=String(row.url||'').split(/[?#]/)[0].match(/-(\d{6,20})\/?$/)?.[1]
    if(id&&found?.[id]===true)row.external=true
  }
  return page
}

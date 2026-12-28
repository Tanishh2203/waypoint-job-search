// Chrome can keep a replaced page frozen for its Back button. A script running
// there never answers, so watch for the change instead of waiting for it.
// Resolves to null when the page was replaced, cannot be read any more, or the
// time is up.
export async function runUntilReplaced(tabId,script,limit=100000){
  const end=Date.now()+limit
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  // A page that hangs does not even answer this. Treat it as unreadable.
  const currentDocument=()=>Promise.race([
    chrome.scripting.executeScript({target:{tabId},injectImmediately:true,func:()=>true}).then(([page])=>page?.documentId||'',()=>''),
    pause(5000).then(()=>'')
  ])
  const first=await currentDocument()
  let settled=false,unreadable=0
  const answer=chrome.scripting.executeScript({target:{tabId},...script}).then(([page])=>page,()=>null).finally(()=>{settled=true})
  const replaced=(async()=>{
    while(!settled&&Date.now()<end){
      await pause(1000)
      if(settled)break
      const now=await currentDocument()
      unreadable=now?0:unreadable+1
      if(first&&now&&now!==first||unreadable>=3){
        await pause(500)
        return null
      }
    }
    return settled?answer:null
  })()
  return Promise.race([answer,replaced])
}

// Foundit sends parts of a page hidden and uncovers them in an animation frame.
// Chrome runs none in a background tab, so those parts stayed hidden there. This
// calls the page's own function (React's) for it. Parts that arrive later then
// appear by themselves. Does nothing on other pages.
export async function uncoverPage(tabId){
  // A page that hangs never answers.
  await Promise.race([new Promise(resolve=>setTimeout(resolve,4000)),chrome.scripting.executeScript({target:{tabId},world:'MAIN',injectImmediately:true,func:()=>{
    if(typeof window.$RV==='function'&&Array.isArray(window.$RB))window.$RV(window.$RB)
  }}).catch(()=>{})])
}

// How the installed Helper behaves when the engine restarts or a board refuses
// the browser. Every outside address is answered by a local server.
import { test, expect } from '@playwright/test'
import { engineHost } from './engine-host.mjs'
import { executablePath, openPlainHelper } from './extension-browser.mjs'

test('an import survives an engine restart, and a board that refuses the browser is left alone',async()=>{
  test.skip(!executablePath,'Install Chromium with: npx playwright install chromium')
  test.setTimeout(90000)
  const visited=[],imports=[]
  let active=0,most=0
  const {evaluate,close}=await openPlainHelper(async({hostname,pathname})=>{
    if(hostname===engineHost){
      imports.push(pathname)
      // A restarting engine answers with the host's own error page.
      if(imports.length===1)return {status:502,body:'<h1>Bad Gateway</h1>'}
      most=Math.max(most,++active)
      await new Promise(resolve=>setTimeout(resolve,2500))
      active--
      return {headers:{'Content-Type':'application/json'},body:JSON.stringify({added:1,found:1,dated:1,relevant:1,message:'1 listing imported.'})}
    }
    if(pathname==='/favicon.ico'||!/foundit|instahyre/.test(hostname))return
    visited.push(hostname+pathname)
    const searches=visited.filter(path=>path.startsWith('www.foundit.in/')).length
    if(hostname==='www.foundit.in'&&searches>1)return {status:403,body:'<title>Access Denied</title><h1>Access Denied</h1>'}
    return '<h1>No results found</h1>'
  })
  try{
    await evaluate(()=>chrome.storage.local.set({searchRoles:'AI Engineer, ML Engineer',searchYears:'2',
      // Saved when the board was linked, before the backend moved.
      engineUrl:'https://old-engine.example.test',
      ...Object.fromEntries(['foundit','instahyre'].flatMap(id=>[['waypoint-board-'+id,'ab'.repeat(24)],['waypoint-auto-'+id,true]]))}))
    const refresh=()=>evaluate(async()=>Object.fromEntries(await Promise.all(['foundit','instahyre'].map(async board=>[board,await chrome.runtime.sendMessage({type:'sync-connected-board',board})]))))
    const first=await refresh()
    // Both boards are saved although the first request failed, one at a time.
    expect(first.instahyre).toMatchObject({ok:true,added:1})
    expect(first.foundit).toMatchObject({ok:true,added:1,pages:1,warning:expect.stringContaining('Foundit is refusing this Chrome for now')})
    expect(imports).toHaveLength(3)
    expect(most).toBe(1)
    // The search stops at the refusal.
    const foundit=()=>visited.filter(path=>path.startsWith('www.foundit.in/')).length
    expect(foundit()).toBe(2)
    // The automatic check that follows a reload does not read either board again.
    const before=visited.length
    await evaluate(()=>chrome.alarms.create('waypoint-board-refresh',{when:Date.now()+50}))
    await expect.poll(()=>evaluate(()=>chrome.alarms.get('waypoint-board-refresh').then(alarm=>!alarm)),{timeout:15000}).toBe(true)
    await new Promise(resolve=>setTimeout(resolve,1500))
    expect(visited).toHaveLength(before)
    // Neither does Refresh jobs, for the board that refused.
    const second=await refresh()
    expect(second.foundit).toMatchObject({ok:false,error:expect.stringContaining('leave it alone until')})
    expect(second.instahyre.ok).toBe(true)
    expect(foundit()).toBe(2)
    // It is read again once the pause is over.
    await evaluate(()=>chrome.storage.local.set({'waypoint-paused-foundit':Date.now()-1}))
    await refresh()
    expect(foundit()).toBe(3)
  }finally{await close()}
})

// The installed Helper's own timer, in a real browser. Every outside address is
// answered by a local server.
import { test, expect } from '@playwright/test'
import { engineHost } from './engine-host.mjs'
import { executablePath, openPlainHelper } from './extension-browser.mjs'

test('each board is read again once its last check is an hour old, also right after a start',async()=>{
  test.skip(!executablePath,'Install Chromium with: npx playwright install chromium')
  test.setTimeout(60000)
  const visited=[]
  const {evaluate,close}=await openPlainHelper(({hostname,pathname})=>{
    if(hostname===engineHost)return {headers:{'Content-Type':'application/json'},body:JSON.stringify({added:0,found:0})}
    if(pathname==='/favicon.ico'||!/hirist|instahyre/.test(hostname))return
    visited.push(hostname)
    return '<h1>No results found</h1>'
  })
  try{
    const timer=()=>evaluate(()=>chrome.alarms.get('waypoint-board-refresh').then(alarm=>alarm&&{every:alarm.periodInMinutes,wait:alarm.scheduledTime-Date.now()}))
    await expect.poll(timer).toMatchObject({every:10})
    expect((await timer()).wait).toBeLessThan(61000)
    // Hirist was read 50 minutes ago and Instahyre 58 minutes ago.
    await evaluate(()=>chrome.storage.local.set({searchRoles:'AI Engineer',searchYears:'2',
      ...Object.fromEntries([['hirist',50],['instahyre',58]].flatMap(([id,minutes])=>[['waypoint-board-'+id,'ab'.repeat(24)],['waypoint-auto-'+id,true],['waypoint-scanned-'+id,Date.now()-minutes*60000]]))}))
    await evaluate(()=>chrome.alarms.create('waypoint-board-refresh',{when:Date.now()+50}))
    await expect.poll(()=>visited.includes('www.instahyre.com'),{timeout:20000}).toBe(true)
    await new Promise(resolve=>setTimeout(resolve,1500))
    expect(visited).not.toContain('www.hirist.com')
    const read=await evaluate(()=>chrome.storage.local.get('waypoint-scanned-instahyre').then(saved=>Date.now()-saved['waypoint-scanned-instahyre']))
    expect(read).toBeLessThan(60000)
  }finally{await close()}
})

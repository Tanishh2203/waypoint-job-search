import { test, expect } from '@playwright/test'
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { engineOrigin } from './engine-host.mjs'

const text=(root,name)=>readFileSync(join(root,name),'utf8')
test('the website and every part of the Helper use the same backend',()=>{
  for(const name of ['extension/board-background.js','extension/chrome-profile.js','extension/manifest.json'])expect(text('.',name).split(engineOrigin).length,name).toBe(2)
})
test('one command moves the website and the Helper to another backend, only if it answers',async({},info)=>{
  const root=info.outputPath('project'),helper=info.outputPath('helper'),other=info.outputPath('other')
  for(const name of ['deploy','extension','shared','package.json'])cpSync(name,join(root,name),{recursive:true})
  mkdirSync(join(root,'public'));mkdirSync(other)
  cpSync('extension',helper,{recursive:true})
  writeFileSync(join(other,'manifest.json'),'{"name":"Something else"}')
  // Stands in for the network: only the new backend answers.
  const network=info.outputPath('network.mjs')
  writeFileSync(network,`globalThis.fetch=async url=>url==='https://new.example.test/api/health'?Response.json({ok:true,helper:'1'}):new Response('Suspended',{status:503})`)
  const run=(...args)=>new Promise(done=>execFile('node',['--import','file://'+network,join(root,'deploy/use-engine.mjs'),...args],{env:{...process.env,WAYPOINT_ROOT:root}},(error,out,err)=>done({code:error?.code||0,out:out+err})))
  const before=text(root,'extension/manifest.json')
  for(const args of [[],['http://new.example.test'],['https://new.example.test/'],['https://down.example.test'],['https://new.example.test',other]]){
    expect((await run(...args)).code).toBe(1)
    expect(text(root,'extension/manifest.json')).toBe(before)
  }
  expect(await run('https://new.example.test',helper)).toMatchObject({code:0})
  const version=JSON.parse(before).version.replace(/\d+$/,last=>Number(last)+1)
  for(const place of [join(root,'extension'),helper]){
    const manifest=JSON.parse(text(place,'manifest.json'))
    expect(manifest.version).toBe(version)
    expect(manifest.host_permissions).toContain('https://new.example.test/*')
    for(const name of ['manifest.json','board-background.js','chrome-profile.js'])expect(text(place,name)).not.toContain(engineOrigin)
  }
  expect(JSON.parse(text(root,'deploy/production.json')).cloudApi).toBe('https://new.example.test')
  expect(text(root,'shared/helper-version.mjs')).toContain("'"+version+"'")
  expect(readFileSync(join(root,'public/waypoint-helper-v'+version+'.zip')).length).toBeGreaterThan(1000)
  expect(await run('https://new.example.test')).toMatchObject({code:0,out:expect.stringContaining('already uses')})
})

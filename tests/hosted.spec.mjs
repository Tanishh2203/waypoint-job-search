import { test, expect } from '@playwright/test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { hostedAccess, hostedLink, pairHosted } from '../server/hosted.mjs'

test('hosted access pairs once and only the configured origin with a bearer can reach the workspace',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'waypoint-hosted-'))
  const config=join(folder,'hosted.json')
  const origin='https://waypoint.example.test',token='a'.repeat(64)
  writeFileSync(config,JSON.stringify({origin,token}))
  const previous=process.env.WAYPOINT_HOSTED_CONFIG
  process.env.WAYPOINT_HOSTED_CONFIG=config
  const app=express()
  app.use((req,res,next)=>{if(!hostedAccess(req,res,next))res.sendStatus(403)})
  app.use(express.json())
  app.post('/api/hosted/pair',(req,res)=>{
    try{res.json(pairHosted(req.get('origin'),req.body.code))}catch(e){res.status(400).json({error:e.message})}
  })
  app.get('/api/workspace',(_req,res)=>res.json({ok:true}))
  const server=app.listen(0,'127.0.0.1')
  await new Promise(resolve=>server.once('listening',resolve))
  const base='http://127.0.0.1:'+server.address().port
  try {
    const preflight=await fetch(base+'/api/workspace',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Headers':'Authorization'}})
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe(origin)
    expect((await fetch(base+'/api/workspace',{headers:{Origin:origin}})).status).toBe(401)
    expect((await fetch(base+'/api/workspace',{headers:{Origin:'https://wrong.example.test',Authorization:'Bearer '+token}})).status).toBe(403)
    expect((await fetch(base+'/api/hosted/link',{headers:{Origin:origin,Authorization:'Bearer '+token}})).status).toBe(403)
    const code=new URL(hostedLink().url).hash.slice('#connect='.length)
    const pair=()=>fetch(base+'/api/hosted/pair',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({code})})
    expect(await (await pair()).json()).toEqual({token})
    expect((await pair()).status).toBe(400)
    const workspace=await fetch(base+'/api/workspace',{headers:{Origin:origin,Authorization:'Bearer '+token}})
    expect(await workspace.json()).toEqual({ok:true})
  } finally {
    await new Promise(resolve=>server.close(resolve))
    if(previous===undefined)delete process.env.WAYPOINT_HOSTED_CONFIG
    else process.env.WAYPOINT_HOSTED_CONFIG=previous
    rmSync(folder,{recursive:true,force:true})
  }
})

import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { helperDownload, helperVersion, isOlderVersion } from '../shared/helper-version.mjs'

test('the Helper download matches the extension source and version',()=>{
  expect(JSON.parse(readFileSync('extension/manifest.json','utf8')).version).toBe(helperVersion)
  const zip='public'+helperDownload
  expect(existsSync(zip),'Run npm run build:helper').toBe(true)
  const files=readdirSync('extension').filter(name=>!name.startsWith('.')).sort()
  expect(execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n').sort()).toEqual(files)
  for(const name of files)expect(execFileSync('unzip',['-p',zip,name]).equals(readFileSync('extension/'+name)),name+' differs. Run npm run build:helper').toBe(true)
})
test('every older Helper is offered an update',()=>{
  for(const version of ['1.9.4','2.1.2','2.2.0','2.2.1',undefined])expect(isOlderVersion(version)).toBe(true)
  for(const version of [helperVersion,'2.10.0','3.0'])expect(isOlderVersion(version)).toBe(false)
})
test('health names the Helper version that the running backend was built with',async({request})=>{
  expect(await (await request.get('/api/health')).json()).toEqual({ok:true,helperProtocol:2,helper:helperVersion})
})

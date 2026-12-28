// Package extension/ as the versioned download with its files at the ZIP root.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { helperDownload, helperVersion } from '../shared/helper-version.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const {version}=JSON.parse(readFileSync(root+'extension/manifest.json','utf8'))
if(version!==helperVersion)throw Error('extension/manifest.json is '+version+' but shared/helper-version.mjs is '+helperVersion+'.')
const target=root+'public'+helperDownload
rmSync(target,{force:true})
execFileSync('zip',['-X','-q',target,...readdirSync(root+'extension').filter(name=>!name.startsWith('.')).sort()],{cwd:root+'extension',stdio:'inherit'})
console.log('Packaged public'+helperDownload)

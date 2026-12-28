import { readFileSync } from 'node:fs'
export const engineOrigin=JSON.parse(readFileSync('deploy/production.json','utf8')).cloudApi
export const engineHost=new URL(engineOrigin).hostname

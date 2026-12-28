import { AsyncLocalStorage } from 'node:async_hooks'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { online } from './person.mjs'

// Several people read the same job boards. Each page of a board is fetched once
// and kept for a while, so that boards get no more questions from fifty people
// than from one. It holds public job lists only, in a file of its own.
const pack=promisify(gzip),unpack=promisify(gunzip),minute=60000
const freshness=new AsyncLocalStorage()
// How old a kept page may be for the work inside `action`, in minutes. With
// `strict` a failed check counts too, for boards that allow one an hour.
export const pagesWithin=(minutes,action,{strict=false}={})=>freshness.run({limit:minutes*minute,strict},action)
let database,get,put,clear
function open(){
  if(database)return
  const main=process.env.WAYPOINT_DB
  database=new DatabaseSync(!main||main===':memory:'?':memory:':join(dirname(resolve(main)),'job-pages.sqlite'))
  database.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=OFF; CREATE TABLE IF NOT EXISTS page (key TEXT PRIMARY KEY, at INTEGER NOT NULL, body BLOB, error TEXT)')
  get=database.prepare('SELECT at,body,error FROM page WHERE key=?')
  put=database.prepare('INSERT OR REPLACE INTO page VALUES (?,?,?,?)')
  clear=database.prepare('DELETE FROM page WHERE at<?')
}
const asked=new Map()
// `load` returns the text of the page. `version` marks a page that only changes
// together with it, such as the text of one posting, so it stays good for a day.
export async function sharedPage(url,load,version=''){
  if(!online)return load()
  open()
  const key=url+(version?'#'+version:''),{limit,strict}=freshness.getStore()||{limit:5*minute}
  const kept=get.get(key),age=kept?Date.now()-kept.at:Infinity
  if(kept?.body&&age<(version?24*60*minute:limit))return (await unpack(kept.body)).toString()
  if(kept?.error&&age<(strict?limit:2*minute))throw Error(kept.error)
  if(!asked.has(key))asked.set(key,(async()=>{
    try{
      const text=await load()
      put.run(key,Date.now(),await pack(text,{level:4}),null)
      return text
    }catch(error){put.run(key,Date.now(),null,String(error.message).slice(0,200));throw error}
  })().finally(()=>asked.delete(key)))
  return asked.get(key)
}
export function forgetOldPages(){
  if(!online)return
  open()
  clear.run(Date.now()-26*60*minute)
}

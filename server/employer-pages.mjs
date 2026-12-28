import { get } from 'node:https'
import { DomUtils, parseDocument } from 'htmlparser2'
import { parsePublication, withinWindow } from '../shared/job-discovery.mjs'
import { sharedPage } from './shared-pages.mjs'

export const readPublicText=(url,version)=>sharedPage(url,()=>download(url),version)
function download(url){
  return new Promise((resolve,reject)=>{
    const request=get(url,{headers:{Accept:'application/json, text/html','Accept-Encoding':'identity'},signal:AbortSignal.timeout(12000)},response=>{
      if(response.statusCode!==200){
        response.resume()
        reject(Error('HTTP '+response.statusCode))
        return
      }
      const chunks=[]
      let size=0
      response.on('data',chunk=>{
        size+=chunk.length
        if(size>4*1024*1024){response.destroy(Error('Employer response exceeded 4 MB.'));return}
        chunks.push(chunk)
      })
      response.on('error',reject)
      response.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')))
    })
    request.on('error',reject)
  })
}
const employers={
  capgemini:{origin:'https://careers.capgemini.com',search:'/search/',path:/^\/job\/.+\/\d+\/$/i,terms:['generative ai','machine learning','AI engineer','data scientist']},
  ey:{origin:'https://careers.ey.com',search:'/ey/search/',path:/^\/ey\/job\/.+\/\d+\/$/i,terms:['artificial intelligence','machine learning','data scientist']}
}
const hasClass=(node,name)=>String(node.attribs?.class||'').split(/\s+/).includes(name)
const value=node=>DomUtils.textContent(node||[]).replace(/\s+/g,' ').trim()
const find=(node,predicate)=>DomUtils.findOne(predicate,node.children||[])
const pertinent=/\b(?:ai|genai|machine learning|deep learning|llm|mlops|data engineer|data scien|computer vision|applied scientist|artificial intelligence)\b/i
function searchRows(html,employer,suits){
  const doc=parseDocument(html)
  return DomUtils.findAll(node=>node.name==='tr',doc.children).flatMap(row=>{
    const link=find(row,node=>node.name==='a'&&hasClass(node,'jobTitle-link'))
    const title=value(link)
    if(!link?.attribs?.href||!suits(title))return []
    const url=new URL(link.attribs.href,employer.origin)
    if(url.origin!==employer.origin||!employer.path.test(url.pathname))return []
    const location=value(find(row,node=>hasClass(node,'jobLocation')))
    const posted=value(find(row,node=>hasClass(node,'jobDate')))
    const marked=parsePublication(posted)
    if(marked&&!withinWindow(marked))return []
    return [{title,url:url.origin+url.pathname,location,posted,id:url.pathname.split('/').at(-2)}]
  })
}
async function addDetail(row){
  const html=await readPublicText(row.url,row.posted||'1')
  const doc=parseDocument(html)
  const meta=key=>find(doc,node=>node.attribs?.itemprop===key)
  const posted=meta('datePosted')?.attribs?.content||row.posted
  const valid=parsePublication(posted)
  if(!valid)return null
  // These career sites display a calendar date to applicants.
  const published=valid.posted.slice(0,10)
  if(!withinWindow({...valid,posted:published,postingPrecision:'day'}))return null
  const expiration=Date.parse(meta('validThrough')?.attribs?.content||'')
  if(Number.isFinite(expiration)&&expiration<Date.now())return null
  const location=value(meta('jobLocation'))||row.location
  const description=value(find(doc,node=>hasClass(node,'jobdescription')))
  return {...row,posted:published,location,description}
}
// `roles` is for somebody who looks for other work than AI, and `suits` says
// which titles fit them.
export async function careersJobs(slug,{roles,suits=title=>pertinent.test(title)}={}){
  const employer=employers[slug]
  if(!employer)return []
  const matches=await Promise.allSettled((roles||employer.terms).map(async term=>{
    const params=new URLSearchParams({q:term,locationsearch:'India',sortColumn:'referencedate',sortDirection:'desc'})
    return searchRows(await readPublicText(employer.origin+employer.search+'?'+params),employer,suits)
  }))
  const good=matches.filter(result=>result.status==='fulfilled')
  if(!good.length)throw Error('The employer search is unavailable.')
  const unique=[...new Map(good.flatMap(result=>result.value).map(row=>[row.id,row])).values()]
  if(!unique.length)return []
  const candidates=unique.slice(0,18)
  const details=[]
  for(let offset=0;offset<candidates.length;offset+=4){
    const batch=await Promise.allSettled(candidates.slice(offset,offset+4).map(addDetail))
    details.push(...batch.flatMap(result=>result.status==='fulfilled'&&result.value?[result.value]:[]))
  }
  return details
}

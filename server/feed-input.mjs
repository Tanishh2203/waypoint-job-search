import { lookup } from 'node:dns/promises'
import { get } from 'node:https'
import ipaddr from 'ipaddr.js'
import { DomUtils, parseDocument } from 'htmlparser2'

const maxFeedBytes=2*1024*1024
const xmlValue=(node,names)=>names.map(name=>DomUtils.textContent(node.children.find(child=>child.name===name)||[]).trim()).find(Boolean)||''
const lists=['jobs','items']
export function parseJobFeed(body){
  const document=body.trim().replace(/^\uFEFF/,'')
  if(document.startsWith('{') || document.startsWith('[')){
    const data=JSON.parse(document)
    const items=Array.isArray(data)?data:lists.map(key=>data[key]).find(Array.isArray)
    if(!Array.isArray(items))throw Error('The feed must contain an items or jobs array.')
    return items.slice(0,500).filter(item=>item && typeof item==='object').map(item=>({
      title:item.title, company:item.company || item._company, location:item.location || item._location, url:item.external_url || item.apply_url || item.url, description:item.content_text || item.description || item.content_html || item.summary, posted:item.date_published || item.posted, mode:item.mode, years:item.years, salary:item.salary, type:item.type
    }))
  }
  const xml=parseDocument(document,{xmlMode:true})
  if(!xml.children.some(child=>['rss','feed','rdf:RDF'].includes(child.name)))throw Error('Expected a JSON Feed, RSS, or Atom job feed.')
  return DomUtils.findAll(node=>['item','entry'].includes(node.name),xml.children).slice(0,500).map(item=>({
    title:xmlValue(item,['title']),company:xmlValue(item,['company','job:company','hiringOrganization']),location:xmlValue(item,['location','job:location']),
    url:item.children.find(c=>c.name==='link' && c.attribs?.href && (!c.attribs.rel || c.attribs.rel==='alternate'))?.attribs.href || xmlValue(item,['link','applyUrl']),
    posted:xmlValue(item,['pubDate','published'])||xmlValue(item,['updated']),dateBasis:xmlValue(item,['pubDate','published'])?'Published':xmlValue(item,['updated'])?'Last updated':'First seen',description:xmlValue(item,['content:encoded','content','description','summary'])
  }))
}
export function jobFeedUrl(value){
  const url=new URL(String(value||''))
  if(url.protocol!=='https:'||url.port||url.username||url.password||!url.hostname.includes('.')||url.hostname.endsWith('.local')||ipaddr.isValid(url.hostname)){
    throw Error('Enter a public HTTPS feed URL without credentials or a custom port.')
  }
  url.hash=''
  return url
}
function publicAddress(value){
  const parsed=ipaddr.process(value)
  return parsed.range()==='unicast'
}
export async function downloadJobFeed(src){
  const url=jobFeedUrl(src.url)
  const addresses=await lookup(url.hostname,{all:true})
  if(!addresses.length||addresses.some(item=>!publicAddress(item.address)))throw Error('The feed host must resolve to a public network address.')
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),15000)
  try{
    const text=await new Promise((resolve,reject)=>{
      const request=get(url,{signal:controller.signal,headers:{Accept:'application/feed+json, application/rss+xml, application/atom+xml, application/json, application/xml, text/xml','Accept-Encoding':'identity'},
        lookup:(host,options,done)=>{
          if(host!==url.hostname)return done(Error('Feed host changed during lookup.'))
          if(options.all)return done(null,addresses)
          const found=addresses.find(item=>!options.family || item.family===options.family)
          if(!found)return done(Error('The provider does not have a matching address.'))
          return done(null,found.address,found.family)
        }},response=>{
        if(response.statusCode!==200){
          response.resume()
          reject(Error('Feed returned HTTP '+response.statusCode+'. Use its final HTTPS URL.'))
          return
        }
        const parts=[]
        let size=0
        response.on('data',chunk=>{
          size+=chunk.length
          if(size>maxFeedBytes){response.destroy(Error('This feed is over 2 MB.'));return}
          parts.push(chunk)
        })
        response.on('error',reject)
        response.on('end',()=>resolve(Buffer.concat(parts).toString('utf8')))
      })
      request.on('error',reject)
    })
    return parseJobFeed(text).map(item=>({...item,url:resolveLink(item.url,url)}))
  } finally { clearTimeout(timer) }
}
function resolveLink(link,base){
  if(typeof link!=='string'||!link.trim())return ''
  try {const u=new URL(link,base);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}
  catch{return ''}
}

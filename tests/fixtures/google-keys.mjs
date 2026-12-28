// Loaded before the engine in google-sign-in.spec.mjs and several-people.spec.mjs.
// Answers for Google with a test key, and for the job boards with two postings.
// It lets nothing else out.
import { appendFileSync } from 'node:fs'
const key=JSON.parse(process.env.FIXTURE_GOOGLE_KEY)
const posted=new Date(Date.now()-86400000).toISOString()
const jobs=['Generative AI Engineer','Digital Marketing Manager'].map((title,index)=>({id:990001+index,title,location:{name:'Pune, India'},absolute_url:'https://careers.example.com/'+(990001+index),first_published:posted,updated_at:posted}))
globalThis.fetch=async address=>{
  const url=String(address)
  if(process.env.FIXTURE_CALLS)appendFileSync(process.env.FIXTURE_CALLS,url+'\n')
  if(url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[key]},{headers:{'cache-control':'public, max-age=3600'}})
  if(process.env.FIXTURE_CALLS&&url.startsWith('https://boards-api.greenhouse.io/')){
    if(/\/jobs\/\d+/.test(url))return Response.json({content:/990001/.test(url)?'&lt;p&gt;Python and RAG, 1-3 years of experience.&lt;/p&gt;':'&lt;p&gt;SEO and Google Ads, 2-4 years of experience.&lt;/p&gt;'})
    return Response.json({jobs})
  }
  throw Error('No network in this test.')
}

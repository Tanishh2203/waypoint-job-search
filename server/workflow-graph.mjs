const edgeId=e=>e.source+'>'+e.target
const integer=(v,low,high,fallback)=>{
  const n=Number(v)
  return Number.isFinite(n)?Math.round(Math.min(high,Math.max(low,n))):fallback
}
export function compileGraph(graph,supported){
  if(!Array.isArray(graph?.nodes)||!Array.isArray(graph?.edges)||graph.nodes.length>22||graph.edges.length>55||!graph.nodes.length)throw Error('Add at least one step. Workflows support up to 22 nodes and 55 connections.')
  const ids=new Set()
  const nodes=graph.nodes.map(n=>{
    if(typeof n?.id!=='string'||!/^[-a-z0-9]{1,45}$/i.test(n.id)||ids.has(n.id)||!supported.includes(n.kind))throw Error('The graph has an invalid or duplicate step.')
    ids.add(n.id)
    return {id:n.id,kind:n.kind,x:integer(n.x,-4000,8000,0),y:integer(n.y,-4000,8000,0)}
  })
  const links=new Set()
  const edges=graph.edges.map(e=>{
    if(!e || !ids.has(e.source)||!ids.has(e.target)||e.source===e.target||links.has(edgeId(e)))throw Error('The graph contains an invalid connection.')
    links.add(edgeId(e))
    return {source:e.source,target:e.target,sourceOnly:String(e.sourceOnly||'').trim().slice(0,65),minimum:integer(e.minimum,0,99,0)}
  })
  const order=[]
  const found=new Map()
  while(order.length<nodes.length){
    const ready=nodes.find(n=>!found.has(n.id) && edges.filter(e=>e.target===n.id).every(e=>found.has(e.source)))
    if(!ready)throw Error('Workflows cannot loop back to an earlier step.')
    const parents=edges.filter(e=>e.target===ready.id).map(e=>found.get(e.source))
    const hasMatches=ready.kind==='Find matches' || parents.some(p=>p.hasMatches)
    const hasContacts=ready.kind==='Find referral contacts' || parents.some(p=>p.hasContacts)
    if(!['Refresh sources','Find matches'].includes(ready.kind)&&!hasMatches)throw Error('Connect a Find matches step before '+ready.kind+'.')
    if(ready.kind==='Prepare outreach'&&!hasContacts)throw Error('Connect a Find referral contacts step before preparing outreach.')
    if(ready.kind==='Find matches' && parents.some(p=>p.hasMatches))throw Error('Find matches is a source step. Connect it after a refresh or use it as the first step on a branch.')
    found.set(ready.id,{hasMatches,hasContacts})
    order.push(ready)
  }
  return {nodes:order,edges}
}
export function linearGraph(steps){
  const nodes=steps.map((kind,index)=>({id:'step-'+index,kind,x:40+(index%3)*238,y:45+Math.floor(index/3)*122}))
  return {nodes,edges:nodes.slice(1).map((node,index)=>({source:nodes[index].id,target:node.id,sourceOnly:'',minimum:0}))}
}
export function inputFor(graph,done,id){
  const jobs=new Map(),contacts=new Map()
  for(const edge of graph.edges.filter(e=>e.target===id)){
    const result=done.get(edge.source)
    if(!result)continue
    const matched=result.jobs.filter(job=>(!edge.sourceOnly || job.source===edge.sourceOnly) && job.match.score>=edge.minimum)
    matched.forEach(job=>jobs.set(job.id,job))
    result.contacts.filter(c=>matched.some(j=>j.company.toLowerCase()===c.company.toLowerCase())).forEach(c=>contacts.set(c.id,c))
  }
  return {jobs:[...jobs.values()],contacts:[...contacts.values()]}
}

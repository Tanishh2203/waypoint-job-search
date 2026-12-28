import React,{useState} from 'react'
import { ReactFlow, Background, Controls, MarkerType, Position } from '@xyflow/react'
import { Link2, Plus, X } from 'lucide-react'
import '@xyflow/react/dist/style.css'
import { Button, Field, Hint, Rows } from './ui'

const labelFor=edge=>[edge.sourceOnly,edge.minimum?'Score ≥ '+edge.minimum:''].filter(Boolean).join(' · ')
const key=edge=>edge.source+'>'+edge.target
const id=()=>crypto.randomUUID()
export default function WorkflowCanvas({graph,update,kinds,portals,readonly=false,completed=[]}){
  const [selected,select]=useState(''),[selectedNode,setSelectedNode]=useState(''),[kind,setKind]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('')
  const nodes=graph.nodes.map(n=>({id:n.id,type:'default',sourcePosition:Position.Right,targetPosition:Position.Left,position:{x:n.x,y:n.y},
    data:{label:n.kind},className:completed.includes(n.id)?'workflow-completed':'',selected:n.id===selectedNode}))
  const edges=graph.edges.map(e=>({...e,id:key(e),label:labelFor(e),type:'smoothstep',animated:completed.includes(e.source)&&!completed.includes(e.target),markerEnd:{type:MarkerType.ArrowClosed}}))
  const selection=graph.edges.find(e=>key(e)===selected)
  const names=Object.fromEntries(graph.nodes.map(n=>[n.id,n.kind]))
  function connect(e){
    if(!e.source||!e.target||e.source===e.target||graph.edges.some(link=>key(link)===key(e)))return
    update({...graph,edges:[...graph.edges,{source:e.source,target:e.target,sourceOnly:'',minimum:0}]})
    select(key(e))
  }
  function nodeChange(changes){
    const meaningful=changes.filter(e=>['position','remove'].includes(e.type))
    if(!meaningful.length)return
    const removed=new Set(meaningful.filter(e=>e.type==='remove').map(e=>e.id))
    const positions=new Map(meaningful.filter(e=>e.type==='position'&&e.position).map(e=>[e.id,e.position]))
    const next=graph.nodes.filter(n=>!removed.has(n.id)).map(n=>({...n,...positions.get(n.id)}))
    update({nodes:next,edges:graph.edges.filter(e=>!removed.has(e.source)&&!removed.has(e.target))})
  }
  function edgeChange(changes){
    const remove=changes.filter(e=>e.type==='remove')
    if(!remove.length)return
    const removed=new Set(remove.map(e=>e.id))
    update({...graph,edges:graph.edges.filter(e=>!removed.has(key(e)))})
  }
  const edit=fields=>update({...graph,edges:graph.edges.map(e=>key(e)===selected?{...e,...fields}:e)})
  return <div className="graph-editor">
    {!readonly&&<div className="graph-actions"><Field label="Step type" as="select" value={kind} onChange={e=>setKind(e.target.value)}><option value="">Choose a step</option>{kinds.map(name=><option key={name}>{name}</option>)}</Field><Button icon={Plus} disabled={!kind||nodes.length>=22} onClick={()=>{update({...graph,nodes:[...graph.nodes,{id:id(),kind,x:35+(nodes.length%3)*210,y:45+Math.floor(nodes.length/3)*105}]});setKind('')}}>Add node</Button></div>}
    <div className="graph-canvas"><ReactFlow
      aria-label={readonly?'Workflow run graph':'Visual workflow canvas'}
      nodes={nodes} edges={edges} onConnect={readonly?undefined:connect} onNodesChange={readonly?undefined:nodeChange} onEdgesChange={readonly?undefined:edgeChange}
      onEdgeClick={readonly?undefined:(_event,edge)=>select(edge.id)} onNodeClick={readonly?undefined:(_event,node)=>setSelectedNode(node.id)} nodesDraggable={!readonly} nodesConnectable={!readonly}
      deleteKeyCode={readonly?null:['Backspace','Delete']} fitView fitViewOptions={{padding:.25,maxZoom:1.16}} minZoom={0.2} maxZoom={2.25}>
      <Background gap={16} color="#ded5ec" />
      <Controls showInteractive={!readonly}/>
    </ReactFlow></div>
    {!readonly&&<>{names[selectedNode]&&<Button icon={X} onClick={()=>{nodeChange([{type:'remove',id:selectedNode}]);setSelectedNode('')}}>Remove {names[selectedNode]}</Button>}<div className="graph-actions graph-connect"><Field label="Connect from" as="select" value={from} onChange={e=>setFrom(e.target.value)}><option value="">Choose a source node</option>{graph.nodes.map(n=><option key={n.id} value={n.id}>{n.kind}</option>)}</Field>
      <Field label="Connect to" as="select" value={to} onChange={e=>setTo(e.target.value)}><option value="">Choose a target node</option>{graph.nodes.map(n=><option key={n.id} value={n.id}>{n.kind}</option>)}</Field><Button icon={Link2} disabled={!from||!to||from===to} onClick={()=>connect({source:from,target:to})}>Connect steps</Button></div>
      <Field label="Connection to edit" as="select" value={selection?selected:''} onChange={e=>select(e.target.value)}><option value="">Select a connection to add conditions</option>{graph.edges.map(e=><option key={key(e)} value={key(e)}>{names[e.source]} → {names[e.target]}</option>)}</Field>
      {selection&&<><Rows><Field label="Source required on this connection" as="select" value={selection.sourceOnly||''} onChange={e=>edit({sourceOnly:e.target.value})}><option value="">Any source</option>{['Manual','Feed',...portals].map(p=><option key={p}>{p}</option>)}</Field><Field label="Minimum score on this connection" type="number" min="0" max="99" value={selection.minimum} onChange={e=>edit({minimum:e.target.value})}/></Rows>
      <Button icon={X} onClick={()=>{update({...graph,edges:graph.edges.filter(e=>key(e)!==selected)});select('')}}>Remove connection</Button></>}
      <Hint>Drag between handles or use the connection fields. A connection can pass only jobs from a chosen source or above a score threshold.</Hint></>}
  </div>
}

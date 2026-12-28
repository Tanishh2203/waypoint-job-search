// The page that somebody sees before signing in: what Waypoint does, a short
// film of it, and a trail that draws itself while you scroll.
import React,{useEffect,useRef,useState} from 'react'
import { ArrowDown, ArrowRight, Bookmark, Building2, Check, CircleAlert, Flag } from 'lucide-react'
import { openBoards } from '../shared/open-boards.mjs'
import { BoardMark } from './board-mark'
import { Mark } from './ui'
import { Demo, Ring } from './welcome-demo'
import { drawMap } from './welcome-map'
import './welcome.css'

const clamp=(value,low=0,high=1)=>Math.min(high,Math.max(low,value))
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

// Gives an element --p, from 0 when it comes into view to 1 when it is almost
// in the middle of the screen. It follows the scrolling softly.
function useArrival(ref,still){
  const [here,setHere]=useState(still)
  useEffect(()=>{
    const element=ref.current
    if(still){element.style.setProperty('--p',1);return}
    let now=0,goal=0,frame=0
    const tick=()=>{
      now+=(goal-now)*.12
      if(Math.abs(goal-now)<.002)now=goal
      element.style.setProperty('--p',now.toFixed(4))
      frame=now===goal?0:requestAnimationFrame(tick)
    }
    const measure=()=>{
      const box=element.getBoundingClientRect(),high=innerHeight
      goal=clamp((high*.9-box.top)/(high*.32+box.height/2))
      setHere(goal>.5)
      if(goal!==now&&!frame)frame=requestAnimationFrame(tick)
    }
    measure()
    addEventListener('scroll',measure,{passive:true});addEventListener('resize',measure)
    return()=>{cancelAnimationFrame(frame);removeEventListener('scroll',measure);removeEventListener('resize',measure)}
  },[still])
  return here
}

function LiveMap({still,strength}){
  const canvas=useRef(null)
  useEffect(()=>drawMap(canvas.current,{still,strength}),[still,strength])
  return <canvas className="w-map" ref={canvas} aria-hidden="true"/>
}

// The dotted route runs through every stop. A marker walks along it at the
// height where you are reading.
function Trail({still,children}){
  const area=useRef(null),route=useRef(null),drawn=useRef(null),walker=useRef(null),[shape,setShape]=useState({width:0,height:0,path:''})
  useEffect(()=>{
    const measure=()=>{
      const root=area.current,box=root.getBoundingClientRect()
      const stops=[...root.querySelectorAll('.w-mark')].map(mark=>{const own=mark.getBoundingClientRect();return [own.left-box.left+own.width/2,own.top-box.top+own.height/2]})
      if(!stops.length)return
      const narrow=box.width<860,bend=narrow?16:150
      // On a phone the route stays beside the text until the last card is past.
      if(narrow)stops.push([stops[0][0],box.height-115])
      let [x,y]=[stops[0][0],0],path='M'+x+' 0'
      for(const [nextX,nextY] of stops){
        const third=(nextY-y)/3
        path+=' C'+(x+bend)+' '+(y+third)+' '+(nextX-bend)+' '+(nextY-third)+' '+nextX+' '+nextY
        x=nextX;y=nextY
      }
      const rest=(box.height-y)/2
      path+=' C'+(x+(narrow?0:bend/2))+' '+(y+rest)+' '+box.width/2+' '+(box.height-rest)+' '+box.width/2+' '+box.height
      setShape({width:box.width,height:box.height,path})
    }
    measure()
    const watch=new ResizeObserver(measure)
    watch.observe(area.current)
    return()=>watch.disconnect()
  },[])
  useEffect(()=>{
    if(!shape.path)return
    const line=route.current,length=line.getTotalLength(),marks=[...area.current.querySelectorAll('.w-mark')]
    const lengthAt=y=>{let low=0,high=length;for(let round=0;round<18;round++){const middle=(low+high)/2;if(line.getPointAtLength(middle).y<y)low=middle;else high=middle}return high}
    let now=-1,goal=0,frame=0
    const show=y=>{
      const reached=lengthAt(y),point=line.getPointAtLength(reached),top=area.current.getBoundingClientRect().top
      drawn.current.style.strokeDasharray=reached+' '+(length+10)
      walker.current.style.transform='translate('+point.x+'px,'+point.y+'px)'
      walker.current.style.opacity=y>30&&y<shape.height-34?1:0
      for(const mark of marks){const own=mark.getBoundingClientRect();mark.classList.toggle('reached',own.top-top+own.height/2<=y+4)}
    }
    if(still){show(shape.height);return}
    const tick=()=>{
      now+=(goal-now)*.14
      if(Math.abs(goal-now)<.4)now=goal
      show(now)
      frame=now===goal?0:requestAnimationFrame(tick)
    }
    const move=()=>{
      goal=clamp(innerHeight*.6-area.current.getBoundingClientRect().top,0,shape.height)
      if(now<0)now=goal
      if(!frame)frame=requestAnimationFrame(tick)
    }
    move()
    addEventListener('scroll',move,{passive:true});addEventListener('resize',move)
    return()=>{cancelAnimationFrame(frame);removeEventListener('scroll',move);removeEventListener('resize',move)}
  },[shape,still])
  return <div className="w-trail" ref={area}>
    <svg width={shape.width} height={shape.height} aria-hidden="true"><path ref={route} d={shape.path} className="route"/><path ref={drawn} d={shape.path} className="drawn"/></svg>
    <span className="w-walker" ref={walker} aria-hidden="true"><Mark size={38}/></span>
    {children}
  </div>
}
function Stop({title,children,scene:Scene,still}){
  const picture=useRef(null),here=useArrival(picture,still)
  return <section className="w-stop"><div className="w-words"><h2>{title}</h2>{children}</div><i className="w-mark" aria-hidden="true"/><div className={'w-scene'+(here?' here':'')} ref={picture} aria-hidden="true"><Scene here={here}/></div></section>
}

const ownAccount=['naukri','foundit','instahyre','hirist','iimjobs']
// Where each tile floats before it comes to the list, in hundredths of the width.
const places=[[-4,-15],[6,38],[-9,60],[14,-13],[19,52],[-6,24],[10,66],[-3,-17],[13,34],[2,57],[4,8],[-12,72]]
const listed=[['Product designer','Paper Kite',94],['UX designer','Monsoon Bank',88],['Interaction designer','Saffron Labs',83]]
const Gather=()=><div className="s-gather"><div className="s-sheet"><div className="s-tiles">{[...ownAccount,...Object.keys(openBoards)].map((id,index)=><span key={id} style={{'--i':index,'--x':places[index%12][0],'--y':places[index%12][1]}}><BoardMark id={id}/></span>)}
  <span style={{'--i':11,'--x':places[11][0],'--y':places[11][1]}}><span className="board-mark pages"><Building2 size={18}/></span></span></div>
  {listed.map(([title,company,score],index)=><div className="s-line" key={title} style={{'--i':index}}><span><b>{title}</b><small>{company}</small></span><em>{score}%</em></div>)}</div></div>

const Fit=({here})=><div className="s-fit"><div className="s-sheet"><header><span><b>Product designer</b><small>Paper Kite, Pune</small></span><Ring score={94} on={here}/></header>
  <p>You know <mark style={{'--i':0}}>Figma</mark> and enjoy <mark style={{'--i':1}}>user research</mark>. You turn what you learn into <mark style={{'--i':2}}>prototypes</mark> and test them with our customers. Experience with <mark className="ask" style={{'--i':3}}>motion design</mark> is a plus.</p></div>
  <ul><li style={{'--i':0}}><Check/>Matches the job you want</li><li style={{'--i':1}}><Check/>Three of your skills</li><li className="ask" style={{'--i':2}}><CircleAlert/>Motion design is not in your resume</li></ul></div>

const Fresh=()=><div className="s-fresh">{[['new','Brand designer','Kettle & Co','Just now'],['a','Product designer','Paper Kite','Today'],['b','UX designer','Monsoon Bank','3 days'],['c','Interaction designer','Saffron Labs','9 days'],['old','Web designer','Old Harbour','16 days'],['saved','Visual designer','Tall Tree Media','Saved']].map(([kind,title,company,when])=><div key={kind} className={'s-line '+kind}><span><b>{title}</b><small>{company}</small></span><em>{kind==='saved'&&<Bookmark/>}{when}</em></div>)}</div>

export function Welcome({signedIn,start}){
  const [still]=useState(calm),[past,setPast]=useState(false),[moved,setMoved]=useState(false),hero=useRef(null)
  useEffect(()=>{
    const watch=new IntersectionObserver(([entry])=>setPast(!entry.isIntersecting),{rootMargin:'-90px 0px 0px'})
    watch.observe(hero.current)
    // The headline must not run through the logo.
    const move=()=>setMoved(scrollY>16)
    move();addEventListener('scroll',move,{passive:true})
    return()=>{watch.disconnect();removeEventListener('scroll',move)}
  },[])
  const label=signedIn?'Open Waypoint':'Get started'
  const go=event=>{if(event.metaKey||event.ctrlKey||event.shiftKey)return;event.preventDefault();start()}
  const Start=({className=''})=><a className={'button w-start '+className} href={signedIn?'/':'/signin'} onClick={go}>{label}<ArrowRight size={19}/></a>
  return <div className={'welcome'+(still?' still':'')}>
    <header className={'w-top'+(past?' past':moved?' moved':'')}><div><a className="brand" href="/welcome" aria-label="Waypoint"><Mark size={34}/><span>Waypoint</span></a>{!signedIn&&<a className="w-signin" href="/signin" onClick={go}>Sign in</a>}{past&&<Start/>}</div></header>
    <main>
      <section className="w-hero"><LiveMap still={still} strength={1}/>
        <div className="w-intro" ref={hero}><h1><span><i>Find jobs that fit you.</i></span> <span><i>Apply in a few clicks.</i></span></h1>
          <div><p>Waypoint collects new jobs from many job boards, compares them with your resume, and shows the best fits first.</p><div className="w-buttons"><Start/><a className="w-more" href="#how" onClick={event=>{event.preventDefault();document.getElementById('how').scrollIntoView({behavior:still?'auto':'smooth'})}}>See how it works<ArrowDown size={18}/></a></div></div></div>
      </section>
      <section className="w-film" aria-label="Demo"><Demo still={still}/></section>
      <div id="how"><Trail still={still}>
        <Stop title={'Many job\u00a0boards. One\u00a0list.'} scene={Gather} still={still}><p>Stop checking the same sites every day. Waypoint reads {Object.keys(openBoards).length} job boards and more than 60 company career pages for you.</p><p>Do you use Naukri, Foundit, Instahyre, Hirist or IIM Jobs? A small Chrome extension on your computer brings those jobs in too.</p></Stop>
        <Stop title="See why a job fits you" scene={Fit} still={still}><p>Every job gets a number that says how well it matches your profile. Waypoint shows what matches, and what to check before you apply.</p></Stop>
        <Stop title="Only fresh jobs" scene={Fresh} still={still}><p>Jobs older than 15 days leave your list by themselves. The ones you saved or applied to stay.</p></Stop>
      </Trail></div>
      <section className="w-end"><LiveMap still={still} strength={.8}/><span className="w-flag" aria-hidden="true"><Flag size={24}/></span>
        <h2>Your turn</h2><p>Sign in, add your resume, and see your first jobs.</p><Start className="large"/>
        <ul><li><Check size={18}/>Sign in with Google, no new password</li><li><Check size={18}/>Other users cannot see your data</li><li><Check size={18}/>Delete your account at any time</li></ul></section>
    </main>
    <footer className="w-foot"><p>The people, companies and jobs on this page are examples. Waypoint does not belong to any of the job boards.</p><a href="/privacy">How your data is handled</a></footer>
  </div>
}

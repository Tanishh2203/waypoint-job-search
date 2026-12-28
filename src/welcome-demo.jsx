// A short film of Waypoint on the welcome page: a cursor signs in, adds a
// resume, picks a job and applies. Everything on screen follows from one
// number, the current beat, so it can pause, repeat and jump.
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { Check, Compass, FileText, MapPin, Pause, Play, RefreshCw, Send, Sparkles, Upload } from 'lucide-react'
import { GoogleMark } from './ui'

const chapters=[
  ['Sign in','One button. There is no form and no new password.'],
  ['Add your resume','Drop your resume in. Waypoint reads it and fills in your profile.'],
  ['See your jobs','New jobs from many places arrive in one list. The higher the number, the better the fit.'],
  ['Shape your resume','Fit your resume to the job. The skills it asks for move to the top.'],
  ['Apply','Press Apply. On the job boards that you connect, Waypoint sends it for you and keeps track.']
]
// [name, milliseconds, chapter, where the cursor goes, does it press there]
const beats=[
  ['hello',1100,0,'rest'],['to-google',900,0,'google'],['google',650,0,'google',true],
  ['resume',700,1,'file'],['grab',450,1,'file',true],['drag',1050,1,'drop'],['drop',500,1,'drop'],['read',1500,1,'drop'],['fill',1500,1,'save'],['save',550,1,'save',true],
  ['jobs',2300,2,'list'],['to-job',800,2,'pick'],['pick',500,2,'pick',true],
  ['job',2000,3,'score'],['to-tailor',750,3,'tailor'],['tailor',450,3,'tailor',true],['tailoring',2500,3,'sheet'],
  ['to-apply',800,4,'apply'],['apply',450,4,'apply',true],['sending',1500,4,'apply'],['sent',1100,4,'apply'],['list',3600,4,'trail']
]
const at=Object.fromEntries(beats.map(([name],index)=>[name,index]))
const total=beats.reduce((sum,[,ms])=>sum+ms,0)
export const demoSeconds=Math.round(total/1000)
const firstOf=chapter=>beats.findIndex(beat=>beat[2]===chapter),lastOf=chapter=>beats.findLastIndex(beat=>beat[2]===chapter)

const jobs=[
  ['Product designer','Paper Kite','Pune',94,'P','#fde1e6','#99233f'],
  ['UX designer','Monsoon Bank','Mumbai',88,'M','#d6eef7','#0f5a76'],
  ['Interaction designer','Saffron Labs','Remote',83,'S','#fdeecb','#74500a'],
  ['Visual designer','Tall Tree Media','Bengaluru',71,'T','#e5f1cc','#446010']
]
const skills=['Illustrator','Figma','Workshops','User research','Prototyping']
const wanted=['Figma','User research','Prototyping']
const sorted=[...wanted,...skills.filter(skill=>!wanted.includes(skill))]

// Counts up once it is on, and starts again from zero when the film repeats.
export function Count({to,on=true,ms=1000}){
  const [value,setValue]=useState(0)
  useEffect(()=>{
    if(!on){setValue(0);return}
    let frame
    const from=performance.now(),step=now=>{
      const part=Math.min(1,(now-from)/ms)
      setValue(Math.round(to*(1-(1-part)**3)))
      if(part<1)frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
    return()=>cancelAnimationFrame(frame)
  },[to,on,ms])
  return value
}
export const Ring=({score,on=true,children})=><span className="w-ring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="17" pathLength="100" style={{strokeDashoffset:on?100-score:100}}/></svg><b>{children??<Count to={score} on={on}/>}</b></span>
const Sign=({size})=><i className="brand-mark" style={{width:size,height:size}}><Compass/></i>
const Tile=({job:[,,,,letter,background,color]})=><i className="w-tile" style={{background,color}}>{letter}</i>

export function Demo({still}){
  const [beat,setBeat]=useState(0),[playing,setPlaying]=useState(!still),[seen,setSeen]=useState(false),[spot,setSpot]=useState({x:0,y:0})
  const box=useRef(null),stage=useRef(null)
  const [name,ms,chapter,target,press]=beats[beat]
  const on=id=>beat>=at[id],during=(from,to)=>beat>=at[from]&&beat<at[to]
  // It plays only while somebody can see it.
  useEffect(()=>{
    let visible=false
    const check=()=>setSeen(visible&&!document.hidden)
    const watch=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;check()},{threshold:.35})
    watch.observe(box.current);document.addEventListener('visibilitychange',check)
    return()=>{watch.disconnect();document.removeEventListener('visibilitychange',check)}
  },[])
  useEffect(()=>{
    if(!playing||!seen)return
    const timer=setTimeout(()=>setBeat(current=>(current+1)%beats.length),ms)
    return()=>clearTimeout(timer)
  },[beat,playing,seen])
  // The cursor goes to where a thing really is, on every screen size. Offsets
  // leave out the movement of a scene that is still sliding in.
  useLayoutEffect(()=>{
    const place=()=>{
      const root=stage.current,goal=root?.querySelector('[data-at="'+target+'"]')
      if(!goal)return
      let x=goal.offsetWidth*.56,y=goal.offsetHeight*.6
      for(let node=goal;node&&node!==root;node=node.offsetParent){x+=node.offsetLeft;y+=node.offsetTop}
      setSpot({x,y})
    }
    place()
    const watch=new ResizeObserver(place)
    watch.observe(stage.current)
    return()=>watch.disconnect()
  },[target])
  function jump(index){
    if(still&&!playing)setBeat(lastOf(index))
    else{setBeat(firstOf(index));setPlaying(true)}
  }
  const scene=beat<at.resume?'signin':beat<at.jobs?'resume':beat<at.job?'jobs':beat<at.list?'job':'list'
  const show=id=>'d-scene d-'+id+(scene===id?' now':'')
  const pressed=id=>press&&target===id?' pressed':''
  return <div className="demo" ref={box}>
    <div className="demo-window" ref={stage} role="img" aria-label="A short film of Waypoint: signing in, adding a resume, choosing a job, fitting the resume to it, and applying.">
      <div className="d-chrome"><i/><i/><i/><span>{location.host}</span></div>
      <div className="d-body" aria-hidden="true">
        <div className={'d-bar'+(scene==='signin'?'':' now')}><b><Sign size="1.3em"/>Waypoint</b>{[['Home',''],['Jobs','jobs job'],['Applications','list'],['Profile','resume']].map(([label,when])=><span key={label} className={when.split(' ').includes(scene)?'here':''}>{label}</span>)}<em>M</em></div>

        <div className={show('signin')}><i className="d-rest" data-at="rest"/><div className="d-card"><Sign size="3em"/><strong>Find jobs that fit you</strong><span className={'d-google'+pressed('google')} data-at="google"><GoogleMark/>Continue with Google</span></div></div>

        <div className={show('resume')}>
          <div className={'d-drop'+(on('drag')?' ready':'')+(on('drop')?' has':'')} data-at="drop">
            {on('drop')?<div className="d-sheet"><b>Mira Sample</b><i/><i/><i/><i className="gap"/><i/><i/><i/><i/>{during('drop','fill')&&<u/>}</div>:<><Upload/><b>Drop your resume here</b></>}
          </div>
          <div className="d-fields"><strong>Your profile</strong>
            <label>Job you want</label><p>{on('fill')?<span className="d-type">Product designer</span>:<s/>}</p>
            <label>City</label><p>{on('fill')?<span className="d-type late">Pune</span>:<s className="short"/>}</p>
            <label>Skills</label><div className="d-chips">{skills.map((skill,index)=><span key={skill} className={on('fill')?'in':''} style={{transitionDelay:350+index*110+'ms'}}>{skill}</span>)}</div>
            <span className={'d-button'+(on('fill')?'':' off')+pressed('save')} data-at="save">Save profile</span></div>
          <span className={'d-file'+(on('grab')?' gone':'')} data-at="file"><FileText/>resume.pdf</span>
        </div>

        <div className={show('jobs')}>
          <strong className="d-title">Good morning, Mira</strong><p className="d-sub" data-at="list"><b><Count to={24} on={scene==='jobs'} ms={1600}/> jobs</b> fit you well</p>
          <div className="d-grid">{jobs.map((job,index)=><article key={job[1]} data-at={index?undefined:'pick'} className={(scene==='jobs'?'in':'')+(index?'':pressed('pick')+(during('to-job','job')?' hover':''))} style={{transitionDelay:scene==='jobs'&&!on('to-job')?250+index*170+'ms':'0ms'}}>
            <header><Tile job={job}/><small>{job[1]}</small><Ring score={job[3]} on={scene==='jobs'}/></header><b>{job[0]}</b><small className="d-place"><MapPin/>{job[2]}</small></article>)}</div>
        </div>

        <div className={show('job')}>
          <div className="d-role"><header><Tile job={jobs[0]}/><small>Paper Kite</small></header><strong className="d-title">Product designer</strong><small className="d-place"><MapPin/>Pune</small>
            <div className="d-actions"><span className={'d-button'+pressed('apply')+(on('sent')?' done':'')} data-at="apply">{on('sent')?<><Check/>Sent</>:on('sending')?<><RefreshCw className="turn"/>Sending…</>:<><Send/>Apply for me</>}</span><span className={'d-button plain'+pressed('tailor')} data-at="tailor"><Sparkles/>Tailor resume</span></div><div className="d-text"><i/><i/><i/><i/></div></div>
          <div className={'d-why'+(on('tailoring')?' back':'')}><div data-at="score"><Ring score={94} on={scene==='job'}/><span><b>Strong match</b><small>Compared with your profile</small></span></div>
            <ul>{['Matches the job you want','You know Figma and user research','In the city you like'].map((line,index)=><li key={line} className={scene==='job'?'in':''} style={{transitionDelay:500+index*280+'ms'}}><Check/>{line}</li>)}</ul></div>
          <div className={'d-tailored'+(on('tailoring')?' in':'')} data-at="sheet"><b>Mira Sample</b><small>Product designer · Pune</small><h6>Skills</h6>
            <div className="d-order">{skills.map((skill,index)=><span key={skill} className={on('tailoring')&&wanted.includes(skill)?'mark':''} style={{transform:'translateY('+(on('tailoring')?sorted.indexOf(skill):index)*100+'%)'}}>{skill}</span>)}</div><i/><i/><i/></div>
        </div>

        <div className={show('list')}>
          <strong className="d-title">Your applications</strong>
          <div className="d-row main"><header><Tile job={jobs[0]}/><span><b>Product designer</b><small>Paper Kite</small></span><em data-at="trail">Sent today</em></header>
            <div className="d-trail"><i/>{['Sent','Interview','Offer'].map((stop,index)=><span key={stop} className={index?'':'on'}><i>{!index&&<Check/>}</i>{stop}</span>)}</div></div>
          {[jobs[1],jobs[2]].map((job,index)=><div className="d-row" key={job[1]}><header><Tile job={job}/><span><b>{job[0]}</b><small>{job[1]}</small></span><em>{index?'Sent':'Interview'}</em></header></div>)}
          <div className="d-toast"><Check/>Your application to Paper Kite was sent</div>
        </div>
      </div>
      {(!still||playing)&&<div className="d-cursor" aria-hidden="true" style={{'--x':spot.x+'px','--y':spot.y+'px','--ms':Math.min(950,Math.max(420,ms-60))+'ms'}}><div className={press?'down':''}>
        {during('grab','drop')&&<span className="d-file held"><FileText/>resume.pdf</span>}
        <svg viewBox="0 0 24 24"><path d="M5 2.6 19.4 13.2l-6.5.9-3.6 5.9z" fill="#15231c" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round"/></svg>{press&&<i key={name}/>}</div></div>}
    </div>
    <div className="demo-controls">
      <button type="button" className="demo-play" aria-label={playing?'Pause the demo':'Play the demo'} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={19}/>:<Play size={19}/>}</button>
      <ol>{chapters.map(([title],index)=>{
        const own=beats.filter(item=>item[2]===index).reduce((sum,item)=>sum+item[1],0)
        const past=beats.slice(0,beat+1).filter(item=>item[2]===index).reduce((sum,item)=>sum+item[1],0)
        const part=index<chapter?1:index>chapter?0:past/own
        return <li key={title}><button type="button" aria-current={index===chapter?'step':undefined} onClick={()=>jump(index)}><i><u style={{transform:'scaleX('+part+')',transitionDuration:index===chapter&&playing&&seen?ms+'ms':'200ms'}}/></i><span>{title}</span></button></li>
      })}</ol>
    </div>
    <p className="demo-says" key={chapter}>{chapters[chapter][1]}</p>
  </div>
}

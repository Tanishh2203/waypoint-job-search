// The height lines of a landscape that slowly changes, as on a hiking map. A
// small hill follows the mouse. Drawn with marching squares: every square of
// the grid gets the piece of line that runs through it.
const hills=[[.16,.2,.3,1,.11,0],[.7,.3,.3,1.3,.08,2],[.46,.92,.36,.9,.07,4],[.97,.74,.28,1.05,.1,1],[.02,.84,.26,.8,.12,3],[.4,.04,.2,.5,.13,5]]
const step=.105,frameTime=1000/30

export function drawMap(canvas,{still=false,strength=1}={}){
  const ctx=canvas.getContext('2d'),mouse={x:0,y:0,tx:0,ty:0,lift:0,wish:0}
  let width=0,height=0,cell=16,cols=0,rows=0,field=new Float32Array(0),frame=0,last=0,shown=0,visible=true
  function size(){
    const box=canvas.getBoundingClientRect(),dots=Math.min(2,devicePixelRatio||1)
    width=box.width;height=box.height
    canvas.width=Math.round(width*dots);canvas.height=Math.round(height*dots)
    ctx.setTransform(dots,0,0,dots,0,0)
    cell=width<700?13:16
    cols=Math.ceil(width/cell)+1;rows=Math.ceil(height/cell)+1
    field=new Float32Array(cols*rows)
  }
  function paint(time){
    const t=time/1000,wide=Math.max(width,height)
    const now=hills.map(([x,y,r,h,speed,phase])=>[(x+.05*Math.sin(t*speed+phase))*width,(y+.06*Math.cos(t*speed*1.3+phase))*height,1/(2*(r*wide*.62)**2),h*(1+.12*Math.sin(t*speed*1.7+phase))])
    if(mouse.lift>.01)now.push([mouse.x,mouse.y,1/(2*(wide*.075)**2),mouse.lift])
    for(let row=0,at=0;row<rows;row++)for(let col=0;col<cols;col++,at++){
      const x=col*cell,y=row*cell
      let sum=.1*Math.sin(x*.006+t*.05)+.1*Math.cos(y*.008-t*.04)
      for(const [hx,hy,k,h] of now){const dx=x-hx,dy=y-hy;sum+=h*Math.exp(-(dx*dx+dy*dy)*k)}
      field[at]=sum
    }
    const thin=new Path2D(),thick=new Path2D()
    for(let row=0;row<rows-1;row++)for(let col=0;col<cols-1;col++){
      const at=row*cols+col,a=field[at],b=field[at+1],c=field[at+cols+1],d=field[at+cols]
      const low=Math.min(a,b,c,d),high=Math.max(a,b,c,d),x=col*cell,y=row*cell
      for(let index=Math.ceil(low/step);index*step<high;index++){
        const l=index*step,kind=(a>l?8:0)|(b>l?4:0)|(c>l?2:0)|(d>l?1:0)
        if(kind===0||kind===15)continue
        const path=index%5?thin:thick
        const top=[x+cell*(l-a)/(b-a),y],right=[x+cell,y+cell*(l-b)/(c-b)],bottom=[x+cell*(l-d)/(c-d),y+cell],left=[x,y+cell*(l-a)/(d-a)]
        const line=(p,q)=>{path.moveTo(p[0],p[1]);path.lineTo(q[0],q[1])}
        if(kind===1||kind===14)line(left,bottom)
        else if(kind===2||kind===13)line(bottom,right)
        else if(kind===3||kind===12)line(left,right)
        else if(kind===4||kind===11)line(top,right)
        else if(kind===6||kind===9)line(top,bottom)
        else if(kind===7||kind===8)line(left,top)
        else if(kind===5){line(left,top);line(bottom,right)}
        else{line(left,bottom);line(top,right)}
      }
    }
    ctx.clearRect(0,0,width,height)
    ctx.save()
    if(shown<1){ctx.beginPath();ctx.arc(width*.7,height*.4,(1-(1-shown)**3)*Math.hypot(width,height),0,Math.PI*2);ctx.clip()}
    ctx.strokeStyle='rgba(169,230,200,'+.2*strength+')';ctx.lineWidth=1;ctx.stroke(thin)
    ctx.strokeStyle='rgba(169,230,200,'+.4*strength+')';ctx.lineWidth=1.5;ctx.stroke(thick)
    ctx.restore()
  }
  function loop(time){
    frame=requestAnimationFrame(loop)
    if(time-last<frameTime-2)return
    shown=Math.min(1,shown+Math.min(80,time-last)/1900)
    last=time
    mouse.x+=(mouse.tx-mouse.x)*.1;mouse.y+=(mouse.ty-mouse.y)*.1;mouse.lift+=(mouse.wish-mouse.lift)*.06
    paint(time)
  }
  function run(){
    cancelAnimationFrame(frame)
    if(still){shown=1;paint(9000);return}
    if(visible&&!document.hidden){last=performance.now();frame=requestAnimationFrame(loop)}
  }
  const area=canvas.parentElement
  const move=event=>{
    if(event.pointerType==='touch')return
    const box=canvas.getBoundingClientRect()
    mouse.tx=event.clientX-box.left;mouse.ty=event.clientY-box.top
    if(mouse.lift<.02){mouse.x=mouse.tx;mouse.y=mouse.ty}
    mouse.wish=.55
  },leave=()=>{mouse.wish=0}
  const sizes=new ResizeObserver(()=>{size();if(still)run();else paint(performance.now())}),seen=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;run()})
  size();sizes.observe(canvas);seen.observe(canvas)
  document.addEventListener('visibilitychange',run)
  area.addEventListener('pointermove',move);area.addEventListener('pointerleave',leave)
  return()=>{cancelAnimationFrame(frame);sizes.disconnect();seen.disconnect();document.removeEventListener('visibilitychange',run);area.removeEventListener('pointermove',move);area.removeEventListener('pointerleave',leave)}
}

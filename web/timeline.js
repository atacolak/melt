'use strict'
// Words, the time ruler and the waveform edit the same interval in the audio clock.
// The engine supplies word boundaries. Within a word, interpolate by displayed width.
let suppressWordClick=false
function consumeWordClick(e){
 if(!suppressWordClick||!e.detail)return false
 suppressWordClick=false;return true
}
function commitLoop(from,to){
 if(!loaded)return
 const end=loaded.x.duration
 const a=limit(Math.min(from,to),0,end),b=limit(Math.max(from,to),0,end)
 if(b-a<.055)return
 selection=[a,b]
 syncFlow();seek(a)
 if(!playing)play()
}
function wordPoint(e){
 const box=$('phrase'),area=box.getBoundingClientRect()
 let best=Infinity,hit
 for(const button of box.children){
  const r=button.getBoundingClientRect()
  const dy=Math.max(0,r.top-e.clientY,e.clientY-r.bottom)
  const dx=Math.max(0,r.left-e.clientX,e.clientX-r.right)
  const distance=dy*(area.width+1)+dx
  if(distance>=best)continue
  const i=Number(button.dataset.word)
  const [,start,end]=loaded.m[i]
  const fraction=limit((e.clientX-r.left)/r.width,0,1)
  best=distance
  hit={i,time:(start+fraction*(end-start))/1000,margin:Math.max(0,end-start)*6/r.width/1000}
 }
 return hit
}
function installTimeline(){
 const box=$('phrase'),rail=$('timeWords')
 let press=null
 function start(e){
  if(!loaded||e.button!==0||e.shiftKey||!e.isPrimary||drag)return
  const words=e.currentTarget===box,handle=e.currentTarget.dataset.edge
  const point=words?wordPoint(e):{time:at(e)}
  if(!point)return
  suppressWordClick=false
  let edge=handle==null?-1:Number(handle)
  if(words&&selection){
   const d=selection.map(t=>Math.abs(t-point.time))
   if(Math.min(...d)<=point.margin)edge=d[0]<d[1]?0:1
  }
  press={id:e.pointerId,words,x:e.clientX,y:e.clientY,edge,source:loaded,anchor:edge>=0?selection[1-edge]:point.time}
  e.target.setPointerCapture(e.pointerId)
 }
 function move(e){
  if(!press||press.id!==e.pointerId||press.source!==loaded)return
  if(!drag&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<4)return
  if(press.words){
   const area=box.getBoundingClientRect()
   if(e.clientY>area.bottom-3)box.scrollTop+=9
   else if(e.clientY<area.top+3)box.scrollTop-=9
  }
  const to=press.words?wordPoint(e)?.time:at(e)
  if(to==null)return
  drag={from:press.anchor,to,timeline:true}
 }
 function finish(e){
  if(!press||press.id!==e.pointerId)return
  const active=press,range=drag
  press=null
  if(range?.timeline)drag=null
  if(active.source!==loaded||e.type==='pointercancel')return
  if(range?.timeline){
   suppressWordClick=active.words
   commitLoop(range.from,range.to)
  }else if(!active.words&&active.edge<0){
   seek(active.anchor);if(!playing)play()
  }
 }
 for(const el of [box,rail,$('trimStart'),$('trimEnd')]){
  if(el.id.startsWith('trim')){
   const index=el.id==='trimStart'?0:1
   el.dataset.edge=index
   el.onkeydown=e=>{
    if(!selection||!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    const next=selection.slice()
    next[index]+=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?.1:.025)
    if(next[1]-next[0]>=.055)commitLoop(...next)
   }
  }
  el.addEventListener('pointerdown',start)
  el.addEventListener('pointermove',move)
  el.addEventListener('pointerup',finish)
  el.addEventListener('pointercancel',finish)
 }
 rail.ondblclick=()=>{selection=null;syncFlow()}
}
let lastBuffer,paintedRegion,paintedGeometry,paintedWord=-1
function paintTimeline(){
 const box=$('phrase'),rail=$('timeWords'),handles=$('loopHandles')
 const range=drag?[Math.min(drag.from,drag.to),Math.max(drag.from,drag.to)]:selection
 handles.hidden=!range||!loaded
 if(!loaded){
  rail.replaceChildren();lastBuffer=null;return
 }
 const span=loaded.x.duration/zoom
 const pct=t=>(t-left)*100/span
 const geometry=[left,span,canvas.clientWidth,$('analysisPanel').hidden].join()
 const region=String(range)
 const fresh=lastBuffer!==loaded||box.firstChild?.dataset?.painted!=='yes'
 if(fresh||geometry!==paintedGeometry){
  rail.replaceChildren()
  if(!$('analysisPanel').hidden){
   for(const [i,[name,a,b]] of loaded.m.entries()){
    const x=pct(a/1000),end=pct(b/1000)
    if(end<=0||x>=100)continue
    const width=Math.max(0,Math.min(100,end)-Math.max(0,x))
    const pixels=width*canvas.clientWidth/100
    const word=node('span',pixels<Math.min(32,6+7*name.length)?'':name)
    word.dataset.word=i;word.title=name
    word.style.left=Math.max(0,x)+'%'
    word.style.width=width+'%'
    rail.append(word)
   }
  }
 }
 if(fresh||geometry!==paintedGeometry||region!==paintedRegion){
  if(range)for(let i=0;i<2;i++){
   const handle=i?$('trimEnd'):$('trimStart'),x=pct(range[i])
   handle.hidden=x<-.01||x>100.01
   handle.style.left=limit(x,0,100)+'%'
   handle.title=handle.getAttribute('aria-label')+' · '+range[i].toFixed(3)+' s'
  }
  for(const btn of box.children){
   const [,a,b]=loaded.m[Number(btn.dataset.word)]
   const from=range?limit((range[0]*1000-a)/Math.max(1,b-a),0,1):0
   const to=range?limit((range[1]*1000-a)/Math.max(1,b-a),0,1):0
   btn.classList.toggle('inLoop',from<to)
   if(from<to){
    btn.style.setProperty('--from',from*100+'%')
    btn.style.setProperty('--to',to*100+'%')
   }
   btn.dataset.painted='yes'
  }
  for(const el of rail.children){
   const [,a,b]=loaded.m[Number(el.dataset.word)]
   el.classList.toggle('inLoop',!!range&&range[0]*1000<b&&range[1]*1000>a)
  }
 }
 if(fresh||geometry!==paintedGeometry||paintedWord!==highlight){
  for(const el of rail.children)el.classList.toggle('on',Number(el.dataset.word)===highlight)
 }
 lastBuffer=loaded;paintedRegion=region;paintedGeometry=geometry;paintedWord=highlight
}

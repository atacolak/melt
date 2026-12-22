class Engine{
 constructor(rate){this.r=rate;this.printBuffer=new Float32Array(rate);this.a=[];this.phase=0;this.lp=0;this.at=0;this.history=new Float32Array(rate);this.combs=[.0297,.0371,.0411,.0437].map(t=>new Float32Array(Math.round(t*rate)));this.running=false;this.pass=0
 this.fog=[.041,.053,.061,.073].map(t=>new Float32Array(Math.round(t*rate)));this.ends=[];this.ehist=new Float32Array(rate);this.ephase=0;this.ecombs=this.combs.map(c=>new Float32Array(c.length))}
 set(m){
 if(m.lab!=null){this.lab=m.lab;this.once=true;this.next=null}
 if(m.ahead!==undefined)this.next=m.ahead
 if(m.params){this.zones=m.zones||null;this.main=this.p=m.params;if(!this.a.length)this.a=this.p.slice()}
 if(m.piece)this.audio.set(m.piece.id,m.piece)
 if(m.blocks){
  if(m.reset)this.audio=new Map()
  if(m.put)this.audio.set(m.put.id,m.put)
  this.blocks=m.blocks;this.hot=null
  this.x={length:m.size};this.ev=m.ev;this.ends=m.ev.filter(e=>e[6])
  if(m.point!=null){this.ramp=0;this.loadAt(m.point)}
 }
 if(m.left){this.blocks=null;this.audio=null;this.ramp=0;this.x=m.left;this.y=m.right;this.ev=m.ev;this.ends=m.ev.filter(e=>e[6]);this.seed=m.seed;this.loadAt(m.point||0,m.continuing)}
 if(m.loop!==undefined)this.loop=m.loop
 if(m.plan){this.pattern=m.plan;this.relocate();this.resumeInner()}
 if(m.jump!=null){if(this.running){this.jump=m.jump;this.ramp=Math.round(this.r*.009)}else this.loadAt(m.jump)}
 if(m.running===false&&this.ramp){this.loadAt(this.jump);this.ramp=0}
 if(m.running!=null)this.running=m.running
 if(m.seed!=null)this.seed=m.seed
 }
 block(k){
  let b=this.hot
  if(!b||k<b.start||k>=b.end)this.hot=b=this.blocks.find(v=>k>=v.start&&k<v.end)
  return b
 }
 read(k,ch){
  if(!this.blocks)return (ch?this.y:this.x)[k]
  let b=this.block(k),d=b&&this.audio.get(b.id)
  return d?(ch?d.r:d.l)[k-b.start]:0
 }
 relocate(){
 this.gidx=0
 while(this.pattern&&this.gidx<this.pattern.echo.length&&this.pattern.echo[this.gidx].at*this.r/1000<this.pos)this.gidx++
 }
 resumeInner(){
  // A zoomed loop may begin after the word onset but before the slice.
  if(this.rep||this.recordLeft||this.copyLeft)return
  let i=this.idx-1,b=this.pattern?.reps?.[i]
  this.inner=null
  if(i<0||!b||!this.ev[i])return
  let at=(this.ev[i][1]+b[2]+(b[6]||0))*this.r/1000
  if(at>this.pos)this.inner={i,at}
 }
 loadAt(t,carry=false){
 this.recordLeft=this.copyLeft=this.printGap=0
 this.pos=Math.min(this.x.length-1,t*this.r);this.idx=0;while(this.idx<this.ev.length&&this.ev[this.idx][1]*this.r/1000<this.pos)this.idx++
 this.boundary=0;while(this.boundary<this.ends.length&&this.ends[this.boundary][6][0]*this.r/1000<this.pos)this.boundary++
 this.relocate();this.voices=[];this.duck=0;this.cut=0;this.air=0;this.echoLevel=0;this.pending=0;if(!carry)for(let c of this.fog)c.fill(0)
 this.inner=null;this.wait=0;this.rep=0;this.resumeInner();this.fade=0;this.last=-1e10;this.boost=0;this.lastEvent='';if(carry)return;this.history.fill(0);this.ehist.fill(0);for(let c of this.ecombs)c.fill(0);for(let c of this.combs)c.fill(0);this.lp=0
 }
 chance(i,n){i=this.ev?.[i]?.[14]??i;let k=(Math.imul(i+17,2654435761)^Math.imul(this.seed+11,1597334677)^n)>>>0;k=Math.imul(k^(k>>>16),0x7feb352d);k=Math.imul(k^(k>>>15),0x846ca68b);return ((k^(k>>>16))>>>0)/4294967296}
 eligible(i){let m=this.ev[i],p=this.p;return m[3]&&this.chance(i,155)<p[m[3]===1?0:1]/100}
 plan(i){
 let m=this.ev[i],p=this.p,r=this.r/1000,prev=i?this.ev[i-1][0]:'',gap=0
 if(/[.!?]$/.test(prev))gap=0
 else if(this.ev[i-1]?.[9]==="sayı"||(/^[0-9]+,$/.test(prev)&&/^[0-9]/.test(m[0])))gap=p[34]
 else if(/[,;:]$/.test(prev))gap=p[6]
 else if(i&&m[5]&&m[0].length>=5&&this.chance(i,815)<p[7]/100)gap=p[8]
 if(gap)gap=Math.max(0,Math.round(gap+(2*this.chance(i,981)-1)*p[45]));return [gap,!!this.pattern?.reps[i]]
 }
 sample(i,key,lo,hi){return lo+this.chance(i,key)*(hi-lo)}
 grain(i,b=this.pattern?.reps[i]){
 let m=this.ev[i],p=this.p,r=this.r/1000,high=p[35],low=Math.min(p[87]||high,high)
 let n=low+Math.floor(this.chance(i,19347)*(high-low+1))
 let limit=Math.round(this.sample(i,742,p[49],p[2])),budget=Math.min(b?.[3]||m[4],limit)
 let gap=this.sample(i,668,p[50],p[3])
 let rest=Math.round(Math.min(gap,p[36]?budget/(n*3):130)*r)
 let length=p[36]?Math.max(1,Math.floor(budget*r/n-rest)):Math.round(budget*r)
 let span=(b?.[3]||m[4])*r,mid=(b?.[4]??m[8])*r
 let skip=Math.max(0,Math.min(span-length,mid-length*.38))
 if(b?.[0]===8)skip=0
 else if(b?.[0]===7)skip=Math.max(0,Math.round((span-length)/2))
 else if(p[81]||p[82])skip=(span-length)*this.sample(i,751,p[81],p[82])/100
 let tape=this.chance(i,1655)<(p[84]||0)/100
 let phantom=n>1&&p[26]>0&&this.chance(i,611)<p[77]/100
 return {length,rest,tape,volume:this.sample(i,319,p[51],p[9]),n:n-Number(phantom),limit,skip,phantom}
 }
 event(i){
 let m=this.ev[i],p=this.p,r=this.r/1000,[gap,repeat]=this.plan(i)
 if(gap>0){this.wait=Math.round(gap*r);this.fade=0;this.lastEvent='Durak +'+gap+' ms'}
 if(m[5])this.boost=(m[2]-m[1])*r
 if(repeat){
 let b=this.pattern.reps[i]
 if(b[2]||b[6])this.inner={i,at:(m[1]+b[2]+(b[6]||0))*r}
 else this.trigger(i)
 }
 }
 trigger(i){
 let b=this.pattern.reps[i];if(!b)return
 let m=this.ev[i],r=this.r/1000,g=this.grain(i)
 this.last=m[1];this.attempts=this.tries=g.n;this.rest=g.rest;this.vol=g.volume
 this.rep=this.length=g.length;this.repSkip=g.tape?0:g.skip
 // Printed tape records one real pass, including live effects and echo.
 // Replay that small buffer without feeding it back through the effects.
 if(g.tape&&this.p[89]){
  this.rep=0;this.printPos=0;this.recordLeft=Math.min(this.printBuffer.length,Math.max(1,Math.round(g.length/2**(this.a[10]/12))))
  this.printTotal=this.recordLeft;this.printLoss=1-this.p[47]/100
 }
 this.lastEvent='↻ '+m[0]+' /'+b[1]+'/ '+this.tries+'×'+Math.round(this.length/r)+' ms';this.fade=0
 }
 target(e,step){
 const [l,h,n]=e[6],p=this.p
 if(!p[23]||l===h)return (h-l)/step
 let jitter=(2*this.chance(l,831)-1)*p[45];if(p[23]===1)return Math.max(30,p[5]+jitter)
 let weight=Math.max(-.42,Math.min(.54,(n-13)*.031))+(e[0].endsWith('?')?.32:e[0].endsWith('!')?.17:0)
 return Math.min(1700,Math.max(60,jitter+p[5]*(1+weight*p[24]/100)+(e[13]||0)*p[80]))
 }
 finish(e,step){
 const [l,h,n,start]=e[6],p=this.p,r=this.r/1000,ms=this.target(e,step)
 // Holds run inside the existing effect clock. No decoder retiming.
 if(e[6][4]){this.wait=Math.round(e[6][4]*r);this.fade=0;return}
 if(l===h)return
 if(p[23]){
 let extra=ms-(h-l)/step
 if(extra>0)this.wait=Math.round(extra*r)
 else this.pos+=Math.min(Math.max(0,h-l-30),-extra*step)*r
 this.lastEvent='Durak '+Math.round(ms)+' ms'
 }

 }

 render(out){
 let o=out[0],a=this.a,r=this.r
 if(!this.running||!this.x)return
 if(this.zones?.length)this.p=this.zones.find(z=>this.pos>=z.lo&&this.pos<z.hi)?.p||this.main
 for(let j=0;j<a.length;j++)a[j]+=(this.p[j]-a[j])*.16
 let step=2**(a[10]/12),bits=2**(15-Math.round(a[14])),echo=Math.round(a[20]*r/1000),sat=1+a[13]/24,delta=6.283185*a[17]/r,mix=a[11]*.01
 let glide=2**(a[57]/12),fb=.46+.0045*a[30],filter=.44-.003*a[30],emix=a[58]*.01,esat=1+a[60]/24,ebits=2**(15-Math.round(a[61])),edelta=6.283185*a[64]/r,edelay=Math.round(a[67]*r/1000)
 for(let i=0;i<o.length;i++){
 if(this.ramp)this.recordLeft=this.copyLeft=this.printGap=0
 if(this.printGap>0){this.printGap--;o[i]=0;continue}
 if(this.copyLeft>0){
  let ix=this.printTotal-this.copyLeft
  o[i]=this.printBuffer[ix]*this.vol*.01*this.printLoss**(this.attempts-this.tries)*Math.min(1,ix/(.004*r),this.copyLeft/(.006*r))
  if(!--this.copyLeft){
   this.printGap=this.rest
   if(--this.tries>0)this.copyLeft=this.printTotal
   else this.fade=0
  }
  continue
 }
 if(this.loop&&(!this.once||this.lab!=null)&&this.pos>=this.loop[1]*r)this.loadAt(this.loop[0])
 if(this.pos>=this.x.length){
  if(this.next){let next=this.next;this.next=null;this.set(next);this.changed=true}
  else if(this.once){this.running=false;this.ended=true;break}
  else{this.loadAt(0);this.pass++}
 }
 if(this.blocks&&!this.audio.has(this.block(this.pos)?.id)){
  if(this.ramp){this.ramp=0;this.loadAt(this.jump);continue}
  break
 }
 let boundary=this.ends[this.boundary]
 if(boundary&&!this.rep&&!this.wait&&this.pos>=boundary[6][0]*r/1000){
 this.boundary++;this.finish(boundary,step);boundary=this.ends[this.boundary]
 }
 if(!this.wait&&this.idx<this.ev.length&&this.pos>=this.ev[this.idx][1]*r/1000){
  if(this.zones?.length)this.p=this.zones.find(z=>this.idx>=z.from&&this.idx<z.to)?.p||this.main
  this.event(this.idx++)
 }
 if(this.inner&&!this.rep&&!this.wait&&this.pos>=this.inner.at){this.trigger(this.inner.i);this.inner=null}
 let echoPlan=this.pattern?.echo
 if(echoPlan&&this.gidx<echoPlan.length&&this.pos>=echoPlan[this.gidx].at*r/1000&&!this.wait&&!this.rep){
 let z=echoPlan[this.gidx++]
 if(this.voices.length<12)this.voices.push({single:z.single,time:-Math.round(z.delay*r/1000),delay:z.delay,level:z.level,head:z.start*r/1000,end:z.end*r/1000,count:0,lp:0,offset:0,stress:z.stress})
 this.lastEvent='↳ '+z.label+' +'+Math.round(z.delay)+' ms'
 }
 let q=0,v=0,stutter=this.rep>0
 if(this.wait>0){this.wait--}
 else{
 let z=this.pos+(this.rep?this.repSkip+this.length-this.rep:0),k=Math.floor(z),f=z-k
 if(k+1<this.x.length){
 q=this.read(k,0)*(1-f)+this.read(k+1,0)*f
 v=this.read(k,1)*(1-f)+this.read(k+1,1)*f
 }
 let g=Math.min(1,this.fade++/(.004*r))
 if(!this.rep&&this.idx<this.ev.length){
 let rem=this.ev[this.idx][1]*r/1000-this.pos
 if(this.inner)rem=Math.min(rem,this.inner.at-this.pos)
 if(this.inner&&rem<.004*r)g*=Math.max(0,rem/(.004*r))
 else if(rem<.004*r){let [pause,retrigger]=this.plan(this.idx);if(pause||retrigger)g*=Math.max(0,rem/(.004*r))}
 }
 if(this.rep){g*=(1-a[47]/100)**(this.attempts-this.tries)*this.vol*.01*Math.min(1,this.rep/(.006*r));if(!--this.rep){this.wait=this.rest;this.fade=0;if(--this.tries>0)this.rep=this.length}}
 else{
 this.pos+=step
 if(this.boost>0){g*=1+a[22]*.01*Math.min(1,this.boost/(.024*r));this.boost-=step}}
 q*=g;v*=g
 }
 let u=q+(v-q)*mix,clean=stutter&&this.p[41],grain=q+(v-q)*(this.p[56]===1?1:this.p[56]===2?0:mix);this.lp+=.24*(u-this.lp);u+=(u-this.lp)*a[12]/52
 u=Math.tanh(u*sat)/(1+a[13]/39)
 if(a[14]>.5)u=Math.round(u*bits)/bits
 if(clean)u=grain;if(out[1])out[1][i]=u
 let h=this.history,j=this.at%r
 this.phase=(this.phase+delta)%6.283185
 u*=1+a[16]*.01*(Math.sin(this.phase)-.55)
 u+=a[15]*.008*h[(j+r-Math.floor((.016+.002*Math.sin(this.at/r*1.65))*r))%r]
 if(clean)u=grain;if(out[2])out[2][i]=u
 let w=0
 for(let c of this.combs){let l=this.at%c.length;w+=c[l];c[l]=(clean?0:u)+c[l]*.76}
 let fx=w*a[18]/235+h[(j+r-echo)%r]*a[19]*.01
 h[j]=(clean?0:u)+fx*.73;this.at++
 let ghost=0
 for(let n=this.voices.length-1;n>=0;n--){
 let tail=this.voices[n];if(++tail.time<0)continue
 let t=tail.offset;tail.offset+=glide;let idx=tail.head+t,k=Math.floor(idx),f=idx-k
 if(idx+1<tail.end&&k+1<this.x.length){
 let x=this.read(k,0)+(this.read(k+1,0)-this.read(k,0))*f,y=this.read(k,1)+(this.read(k+1,1)-this.read(k,1))*f
 let u=x+(y-x)*emix
 if(tail.stress)u*=1+a[69]*.01
 tail.lp+=.24*(u-tail.lp);u+=(u-tail.lp)*a[59]/52
 u=Math.tanh(u*esat)/(1+a[60]/39)
 if(a[61]>.5)u=Math.round(u*ebits)/ebits
 let scale=Math.min(1,(tail.end-tail.head)/(glide*r*.001*Math.max(1,a[71]+a[72])))
 let env=Math.min(1,t/Math.max(1,a[71]*scale*r*.001*glide),(tail.end-idx)/Math.max(1,a[72]*scale*r*.001*glide))
 ghost+=u*tail.level*.01*(.5-.5*Math.cos(Math.PI*env))*(.55**tail.count)
 }else if(!tail.single&&++tail.count<Math.round(a[31])){tail.offset=0;tail.time=-Math.round(tail.delay*r/1000)}
 else this.voices.splice(n,1)
 }
 this.ephase=(this.ephase+edelta)%6.283185
 let eh=this.ehist
 ghost*=1+a[63]*.01*(Math.sin(this.ephase)-.55)
 ghost+=a[62]*.008*eh[(j+r-Math.floor((.016+.002*Math.sin(this.at/r*1.65))*r))%r]
 let wet=0
 for(let c of this.ecombs){let l=this.at%c.length;wet+=c[l];c[l]=ghost+c[l]*.76}
 let room=wet*a[65]/235+eh[(j+r-edelay)%r]*a[66]*.01
 eh[j]=ghost+room*.73
 ghost=(ghost+room)*a[68]*.01
 this.air+=filter*(ghost-this.air);let diff=0
 for(let c of this.fog){let at=this.at%c.length;diff+=c[at];c[at]=this.air+c[at]*fb}
 this.duck+=((Math.min(1,Math.abs(u)*15))-this.duck)*(Math.abs(u)*15>this.duck?.014:.00055)
 let phantom=(this.air+diff*a[30]/245)*(this.p[26]?1:0)*(1-this.duck*a[32]*.01)
 fx+=phantom
 if(out[3])out[3][i]=phantom
 let gain=this.loop&&(!this.once||this.lab!=null)?Math.min(1,Math.max(0,(this.loop[1]*r-this.pos)/(.008*r))):1
 if(this.ramp>0){gain*=this.ramp/(.009*r);if(!--this.ramp)this.loadAt(this.jump)}
 o[i]=gain*Math.tanh((u+fx-phantom)*a[21]*.01+phantom)
 if(this.recordLeft>0){
  this.printBuffer[this.printPos++]=o[i]
  o[i]*=Math.min(1,this.recordLeft/(.005*r))
  if(!--this.recordLeft){this.copyLeft=this.printTotal;this.printGap=this.rest}
 }
 }
 }
}
// Monitoring only. Overlap-add adjacent signal periods at their original pitch.
// Source DSP, glitch durations and offline renders always run on the model clock.
class SlowMonitor{
 constructor(){
  this.hop=384;this.tail=new Float32Array(384);this.frame=new Float32Array(384)
  this.buf=new Float32Array(4096);this.temp=new Float32Array(128);this.slot=[this.temp]
  this.window=Float32Array.from({length:384},(_,i)=>.5-.5*Math.cos(Math.PI*i/383))
  this.reset()
 }
 reset(){this.head=0;this.read=this.hop;this.avail=0;this.first=true}
 fill(e,rate){
  const H=this.hop,S=210,x=this.buf,t=this.tail
  let center=Math.round(this.head),lo=Math.max(0,center-S),hi=center+S
  while(this.avail<hi+2*H){
   this.temp.fill(0);e.render(this.slot);x.set(this.temp,this.avail);this.avail+=128
  }
  let best=center,cost=-Infinity
  if(!this.first){
   let power=1e-10
   for(let j=0;j<H;j+=4)power+=t[j]*t[j]
   for(let k=lo;k<=hi;k++){
    let cross=0,energy=1e-10
    for(let j=0;j<H;j+=4){let v=x[k+j];cross+=v*t[j];energy+=v*v}
    let score=cross/Math.sqrt(energy*power)-.09*((k-center)/S)**2
    if(score>cost){cost=score;best=k}
   }
  }
  for(let j=0;j<H;j++){
   let w=this.first?1:this.window[j]
   this.frame[j]=t[j]*(1-w)+x[best+j]*w
   t[j]=x[best+j+H]
  }
  this.read=0;this.first=false;this.head+=rate*H
  let shift=Math.max(0,Math.floor(this.head)-S)
  if(shift){x.copyWithin(0,shift,this.avail);this.avail-=shift;this.head-=shift}
 }
 render(e,rate,out){
  for(let i=0;i<out.length;i++){
   if(this.read===this.hop)this.fill(e,rate)
   out[i]=this.frame[this.read++]
  }
 }
}
if(typeof registerProcessor==='function'){
 class Live extends AudioWorkletProcessor{
  constructor(){
   super();this.e=new Engine(sampleRate);this.t=0;this.speed=1;this.slow=new SlowMonitor()
   this.port.onmessage=({data:m})=>{
    if(m.speed!=null&&m.speed!==this.speed){this.speed=m.speed;this.slow.reset()}
    if(m.left||m.jump!=null)this.slow.reset()
    this.e.set(m)
   }
  }
  process(_,outs){
   let e=this.e
   if(this.speed===1)e.render([outs[0][0],outs[1][0],outs[2][0],outs[3][0]])
   else if(e.running)this.slow.render(e,this.speed,outs[0][0])
   if(e.changed||e.ended||(e.running&&++this.t%6===0)){
    this.port.postMessage([e.pos/sampleRate,e.idx,e.lastEvent,e.lab,!!e.ended])
    e.changed=e.ended=false
   }
   return true
  }
 }
 registerProcessor('melt',Live)
}
if(typeof module!=='undefined')module.exports=Engine

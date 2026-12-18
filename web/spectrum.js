'use strict'
// Read the actual WAV, including post-synthesis repeats, rests and output FX.
// The horizontal axis is output time, independent of the source word clock.
function drawSpectrum(canvas, pcm, rate) {
 const N=1024, W=1400,H=398, left=60
 const re=new Float64Array(N),im=new Float64Array(N)
 const window=new Float64Array(N),cos=new Float64Array(N),sin=new Float64Array(N)
 const order=new Uint16Array(N)
 for(let i=0;i<N;i++){
  cos[i]=Math.cos(-2*Math.PI*i/N)
  sin[i]=Math.sin(-2*Math.PI*i/N)
  window[i]=.5-.5*cos[i]
  order[i]=(order[i>>1]>>1)|((i&1)<<9)
 }
 const colors=[[10,13,23],[26,30,55],[55,48,94],[113,63,118],[184,77,100],[236,131,88],[255,209,132],[255,253,198]]
 const palette=Array.from({length:256},(_,i)=>{
  let p=i*7/255,j=Math.min(6,Math.floor(p))
  return colors[j].map((v,k)=>Math.round(v+(colors[j+1][k]-v)*(p-j)))
 })
 canvas.width=W+left;canvas.height=H+38
 const g=canvas.getContext('2d'),img=g.createImageData(W,H),pixels=img.data
 const bins=Array.from({length:H},(_,y)=>Math.round(N/rate*8000*(70/8000)**(y/(H-1))))
 for(let x=0;x<W;x++){
  let from=Math.floor(x*pcm.length/W)-N/2
  im.fill(0)
  for(let i=0;i<N;i++)re[order[i]]=(pcm[from+i]||0)*window[i]/32768
  for(let half=1;half<N;half*=2){
   for(let i=0;i<N;i+=2*half)for(let j=0;j<half;j++){
    let a=i+j,b=a+half,k=j*N/(half*2)
    let r=cos[k]*re[b]-sin[k]*im[b],v=cos[k]*im[b]+sin[k]*re[b]
    re[b]=re[a]-r;im[b]=im[a]-v;re[a]+=r;im[a]+=v
   }
  }
  for(let y=0;y<H;y++){
   let k=bins[y],db=10*Math.log10((re[k]**2+im[k]**2)*16/(N*N)+1e-14)
   let color=palette[Math.max(0,Math.min(255,Math.round((db+82)*255/78)))],offset=4*(W*y+x)
   pixels[offset]=color[0];pixels[offset+1]=color[1];pixels[offset+2]=color[2];pixels[offset+3]=255
  }
 }
 g.putImageData(img,left,0);g.fillStyle='#c8d3df';g.font='17px monospace'
 g.textAlign='right'
 for(let hz of [100,200,500,1000,2000,4000,8000]){
  let y=Math.log(8000/hz)/Math.log(8000/70)*(H-1)
  g.fillText(hz,left-9,Math.max(16,y+5))
 }
 const duration=pcm.length/rate
 g.textAlign='left'
 let step=[.01,.02,.05,.1,.2,.5,1,2,5,10,15,30,60].find(t=>t>duration/15)||120
 for(let t=0;t<duration*.978;t+=step)g.fillText(+t.toFixed(2)+'s',left+t*W/duration,H+24)
}
async function inspectOutput(render,label){
 const dialog=$('specDialog'),audio=$('specAudio'),plot=$('specPlot'),line=$('specLine')
 let url,raf,alive=true
 function update(){
  let ratio=audio.duration?audio.currentTime/audio.duration:0
  line.style.left=(60+ratio*1400)/1460*100+'%'
  if(!audio.paused)raf=requestAnimationFrame(update)
 }
 $('specClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  alive=false;audio.pause();cancelAnimationFrame(raf)
  audio.removeAttribute('src');audio.load()
  if(url)URL.revokeObjectURL(url)
 }
 plot.hidden=line.hidden=audio.hidden=true
 $('specLabel').textContent=ui("Çıkış hesaplanıyor…","Rendering output…");dialog.showModal()
 try{
  const blob=await render(),bytes=await blob.arrayBuffer()
  if(!alive)return
  const pcm=new Int16Array(bytes,44),rate=new DataView(bytes).getUint32(24,true)
  let peak=0,sq=0
  for(let v of pcm){peak=Math.max(peak,Math.abs(v));sq+=v*v}
  const db=v=>v?(20*Math.log10(v/32768)).toFixed(1):'−∞'
  drawSpectrum(plot,pcm,rate)
  $('specLabel').textContent=label+'   ·   '+(pcm.length/rate).toFixed(2)+ui(" sn   ·   RMS "," s   \u00b7   RMS ")+db(Math.sqrt(sq/pcm.length))+ui(" dBFS   ·   tepe "," dBFS   \u00b7   peak ")+db(peak)+' dBFS'
  audio.src=url=URL.createObjectURL(blob)
  plot.hidden=line.hidden=audio.hidden=false
  audio.onplay=audio.onseeked=()=>{cancelAnimationFrame(raf);update()}
  plot.onclick=e=>{
   const t=((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*1460-60)/1400
   audio.currentTime=Math.min(1,Math.max(0,t))*pcm.length/rate;audio.play()
  }
  update()
 }catch(e){if(alive)$('specLabel').textContent=e.message}
}

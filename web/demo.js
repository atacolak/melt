'use strict'
// Only the text is fixed. Both the formant examples and the sound cards
// use B's donor, fusion, pronunciation, oscillator and output chain.
const samplesByGroup=[
 'A quiet signal travels through the machine.',
 'Light, metal, noise, relay, wire, yellow.',
 'Ocean, echo, iris, atom, orbit, engine.',
 'Cat, time, pulse, signal, code, zero.',
 'Machine, radar, banana, river, delay, echo.',
 'Inside, amber, open, filter, contact, ocean.',
 'Light, moon, rain, code, glow, time.'
]
function candidateGroup(key){return /^p[0-9]+$/.test(key)?Math.max(0,repeatIndex.indexOf(+key.slice(1),1)):0}
let demo=null
function closeDemo(){
 if(!demo)return
 demo.dispose();demo=null
}
function demoRequest(text){
 const {design}=MeltLayers.effective(cfg,mix,muted)
 return {...payload(),...speechOptions(),text,design,paragraphEnd:false,opts:[0,0,0,$('voice').selectedIndex,0,-1,0,0]}
}
function auditionBuffer(r,group,solo){
 const {x,m}=r,p=MeltLayers.effective(cfg,mix,solo&&group?new Set([...muted].filter(v=>v!==7)):muted).values
 if(solo&&group){
  for(let i of repeatIndex.slice(1))if(i!==repeatIndex[group])p[i]=0
  p[4]=0;p[86]=0
 }
 return renderPreview(r,p,seed,restricted,phones)
}
function auditionPlay(buffer,at,done,loop=false){
 pause();ctx.resume()
 const voice=ctx.createBufferSource()
 voice.buffer=buffer;voice.loop=loop;voice.connect(ctx.destination)
 voice.onended=done;voice.start(0,at)
 return voice
}
function openDemo(hint,b,key){
 closeDemo()
 hint.hidden=false;b.setAttribute('aria-expanded','true')
 const g=candidateGroup(key)
 let area=node('div','','demo'),controls=node('div','','row'),title=node('div','','space')
 let status=node('small',''),count=node('code',''),wave=node('div','','sampleWave'),pic=node('canvas',''),needle=node('i','')
 let words=node('div','','sampleWords'),label=node('small',''),clock=node('code','')
 let pendingTake,cacheKey,source=null,buf,anchor=0,offset=0,cycle=false,solo=!!g,turn=0,timer,raf
 const back=button('−1 s',()=>seekTo(time()-1)),next=button('+1 s',()=>seekTo(time()+1))
 const start=button('▶',()=>source?stop():begin(),'audition')
 const again=button('↻',()=>{cycle=!cycle;again.setAttribute('aria-pressed',cycle);if(source)source.loop=cycle})
 start.title=ui('Dinle / duraklat','Play / pause');again.title=ui('Döngü','Loop')
 const modeKey=button('',()=>{solo=!solo;refresh()})
 wave.tabIndex=0;wave.setAttribute('role','slider');wave.setAttribute('aria-label',ui('Örnek konumu','Sample position'));wave.setAttribute('aria-valuemin',0)
 let time=()=>!source?offset:cycle?(ctx.currentTime-anchor)%buf.duration:Math.min(buf.duration,ctx.currentTime-anchor)
 function draw(){
  if(!buf)return
  let t=time()
  needle.style.left=(t/buf.duration*100)+'%'
  wave.setAttribute('aria-valuenow',t.toFixed(2))
  clock.textContent=t.toFixed(1)+' / '+buf.duration.toFixed(1)+' s'
  if(source)raf=requestAnimationFrame(draw)
 }
 function stop(){
  if(!source)return
  offset=time();source.onended=null;source.stop();source.disconnect();source=null;start.textContent='▶';cancelAnimationFrame(raf);draw()
 }
 function begin(){
  if(!buf)return
  stop();if(offset>=buf.duration-.015)offset=0
  anchor=ctx.currentTime-offset
  source=auditionPlay(buf,offset,()=>{stop();offset=0;draw()},cycle)
  start.textContent='Ⅱ';draw()
 }
 function seekTo(t,play=false){
  if(!buf)return
  const resume=source||play;stop();offset=limit(t,0,buf.duration-.001)
  if(resume)begin();else draw()
 }
 wave.onpointerdown=e=>{wave.setPointerCapture(e.pointerId);wave.onpointermove(e)}
 wave.onpointermove=e=>{if(buf&&wave.hasPointerCapture(e.pointerId)){const box=wave.getBoundingClientRect();seekTo((e.clientX-box.left)*buf.duration/box.width)}}
 wave.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seekTo(time()+(e.key==='ArrowRight'?.2:-.2))}}
 area.onkeydown=e=>{if(e.code==='Space'){e.stopPropagation();if(e.target.tagName!=='BUTTON'){e.preventDefault();start.click()}}}
 title.append(status,count);wave.append(pic,needle);controls.append(start,back,next,again,clock)
 if(g)controls.append(modeKey)
 area.append(title,wave,controls,words,label);hint.append(area)
 function dispose(){turn++;clearTimeout(timer);stop();area.remove();hint.hidden=true;b.setAttribute('aria-expanded','false')}
 function refresh(delay=0){
  const id=++turn;clearTimeout(timer)
  start.disabled=!buf;status.textContent=ui('Ses hazırlanıyor…','Rendering…')
  const tr=['Makinenin içinden sakin bir ses geçiyor.','Lale, masa, nehir, rota, yol, renk.','Ağaç, elma, ışık, ipek, orman, ördek, uçak, üzüm.','Kedi, taş, para, sinyal, çatı, zeytin.','Makine, radar, kalem, dere, zaman, telefon.','İnce, altın, açık, filtre, uzak, ortak.','Işık, buğday, deniz, kalem, zaman, sinyal.']
  const req=demoRequest(isTR()?tr[g]:samplesByGroup[g])
  modeKey.textContent=solo?ui('Yalnız bu sıra','This row only'):ui('Tüm ayarlar','Full settings')
  modeKey.title=ui('Sıra ve profil arasında geç','Switch between row and profile')
  label.textContent=solo?ui('Diğer sıralar kapalı, en az ara 0 sn. Ses ve ünlü filtreleri korunur.','Other rows muted, gap 0 s. Phone and vowel filters still apply.'):ui('B tasarımı · tüm katman ayarları geçerli.','B design · all layer settings apply.')
  timer=setTimeout(async()=>{
   try{
    const hash=JSON.stringify(req)
    if(cacheKey!==hash){cacheKey=hash;pendingTake=obtainOne(req,-1)}
    const {r}=await pendingTake
    if(id!==turn)return
    const {buffer,starts,ticks,plan,p}=auditionBuffer(r,g,solo)
    const resume=!!source;stop();buf=buffer;offset=Math.min(offset,buf.duration)
    start.disabled=false
    status.textContent='B · '+(current||$('voice').value)+'  /  '+(g?get(key)+'%':groups[tab][0])
    count.textContent=ticks.length+' / '+r.m.length+ui(' kelimede tekrar',' words repeated')
    const a=buf.getChannelData(0),c=pic.getContext('2d')
    pic.width=1200;pic.height=96
    c.fillStyle='#9caebe'
    for(let x=0;x<pic.width;x+=3){
     let peak=0
     for(let j=Math.floor(x*a.length/pic.width);j<Math.floor((x+3)*a.length/pic.width);j++)peak=Math.max(peak,Math.abs(a[j]))
     let h=Math.max(1,peak*48)
     c.fillRect(x,48-h,2,h*2)
    }
    c.fillStyle='#ff96ac'
    for(let t of ticks)c.fillRect(t/buf.duration*pic.width,1,4,94)
    words.replaceChildren()
    r.m.forEach((m,i)=>{
     const choices=pairs(m).filter(q=>q[0]===g)
     const hit=plan.reps[i],head=m[0].replace(/[,.]$/,'')
     const chip=button(head,()=>seekTo(Math.max(0,starts[i]-.04),true),hit?'hit':'')
     if(g){
      const phon=choices.map(q=>symbolic(q[1])).join(' · ')||'—'
      chip.append(node('small',phon+(hit?.[0]===7?' → '+symbolic(hit[1]):'')))
      chip.title='/'+symbolic(m[10])+'/ · '+(choices.length?(100*repeatChance(m,p,g)).toFixed(1)+'%':ui('Uygun çift yok','No eligible pair'))
     }
     if(g&&!hit){
      const excluded=plan.skipped.find(x=>x.i===i)
      const why=!choices.length?ui('çift yok','no pair'):excluded?excluded.muted?ui('ünlü kapalı','vowel muted'):ui('zayıf ünlü','weak vowel'):plan.conflicts.includes(i)?ui('en az ara','gap'):p[86]?ui('kapalı','muted'):restricted&&!choices.some(q=>new Set(phones).has(q[1])===(restricted===1))?ui('filtre','filter'):p[84]===100&&p[85]&&!m[12]?.[2]?ui('ünlü yok','no vowel'):''
      if(why)chip.append(node('small',why))
     }
     words.append(chip)
    })
    if(g)label.textContent+=ui(' Pembe = tekrar. Ok = teypte duyulan ünlü.',' Pink = repeat. Arrow = vowel in the loop.')
    if(resume)begin();else draw()
    if(!delay)hint.parentElement.scrollIntoView({block:'nearest'})
   }catch(e){if(id===turn){cacheKey=null;stop();start.disabled=true;status.textContent=e.message;count.textContent=''}}
  },delay)
 }
 function symbolic(s){return Array.from(s,symbol).join('')}
 demo={refresh,dispose,stop,hint}
 refresh()
}
let aidTicket=0
function stopVowels(){
 aidTicket++;if(external){external.stop();external=null}
 for(const b of $('vowels').children)b.classList.remove('on')
}
async function soundVowel(b,i){
 stopVowels();const ticket=aidTicket,req=demoRequest('Vocal.')
 req.lex={vocal:['/ˈɑ/','/ˈi/','/ˈu/'][i]}
 b.classList.add('on');$('aidState').textContent=ui('Hazırlanıyor…','Rendering…')
 try{
  const {r}=await obtainOne(req,-1)
  if(ticket!==aidTicket)return
  const {buffer}=auditionBuffer(r,0,false)
  $('aidState').textContent='B · '+(current||$('voice').value)+' · '+r.m[0][10]
  external=auditionPlay(buffer,0,()=>{if(ticket===aidTicket)stopVowels()})
 }catch(e){if(ticket===aidTicket){stopVowels();$('aidState').textContent=e.message}}
}

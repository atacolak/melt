'use strict'
// Only the text is fixed. Both the formant examples and the sound cards
// use the design's donor, fusion, pronunciation, oscillator and output chain.
const samplesByGroup=[
 'A quiet signal travels through the machine.',
 'Light, metal, noise, relay, wire, yellow.',
 'Ocean, echo, iris, atom, orbit, engine.',
 'Cat, time, pulse, signal, code, zero.',
 'Machine, radar, banana, river, delay, echo.',
 'Inside, amber, open, filter, contact, ocean.',
 'Light, moon, rain, code, glow, time.'
]
// Two short takes per control. The text alone is fixed. Context and voice
// come from the editor, including the current pronunciation dictionary.
const listeningExamples={
 rate:['The slow signal speeds up and fades away.','A second later, the machine answers.'],
 vowel:['A long blue line leads home.','The alarm is already audible.'],
 commaVowel:['We agree, everyone is ready.','Stay, I need you here.'],
 endVowel:['Let it go. I know.','Can you see me? I can see you.'],
 listVowel:['1, 2, 3, 4.','10, 20, 30, 40.'],
 asideVowel:['X is, ahem, Y. The silence is, tbh, a little suspicious.','The silence is, to be honest, a little suspicious.'],
 asidePitch:['The machine is, actually, awake.','We are, in fact, still here.'],
 commaTime:['Wait, listen, then move.','When the light turns blue, open the door.'],
 sentenceTime:['Wait. Wait. We are nearly there.','Are you there? I can hear you.'],
 numberTime:['1, 2, 3, 4, 5.','10, 20, 30, 40.'],
 paragraphTime:['The signal fades away.','We can begin.'],
 ending:['Stay with me, I know the way.','We agree. Everyone is ready.'],
 reset:['We agree, everyone is ready.','Hold on. Now open your eyes.'],
 questionScope:['Are you there?','After all this, can you hear me?'],
 tailRatio:['hey ata, are you here? can you hear me?','One moment. Ready now?']
}
const turkishExamples={
 rate:['Biraz sonra ses hızlanıyor.','Beni iyi dinle.'],
 vowel:['Mavi kuşlar uzaklara uçtu.','Buraya doğru geliyor.'],
 commaVowel:['Dur, beni bekle.','Şimdi, buraya gel.'],
 endVowel:['Seni duyuyorum.','Orada mısın?'],
 commaTime:['Bekle, dinle, sonra devam et.','Işık yanınca, kapıyı aç.'],
 sentenceTime:['Hazırım. Başlayalım.','Beni duyuyor musun? Buradayım.'],
 paragraphTime:['Sinyal kayboldu.','Yolun sonu burası.'],
 ending:['Yanımda kal, yolu biliyorum.','İyiyim. Her şey yolunda.'],
 reset:['Anlaştık, şimdi başlayalım.','Dur. Şimdi gözlerini aç.'],
 questionScope:['Orada mısın?','Peki, bizi duyuyor musun?'],
 tailRatio:['Beni duyuyor musun? Söyle.','Biraz daha.']
}
function candidateGroup(key){return /^p[0-9]+$/.test(key)?Math.max(0,repeatIndex.indexOf(+key.slice(1),1)):0}
let demo=null
function closeDemo(){
 if(!demo)return
 demo.dispose();demo=null
}
function demoRequest(text){
 const {design}=MeltLayers.effective(cfg,mix,muted)
 const {directions,...plain}=payload()
 return {...plain,...speechOptions(),text,design,paragraphEnd:false,opts:[0,0,0,$('voice').selectedIndex,0,-1,0,0]}
}
function auditionBuffer(r,group,solo){
 const {x,m}=r,p=MeltLayers.effective(cfg,mix,solo&&group?new Set([...muted].filter(v=>v!==7)):muted).values
 if(solo&&group){
  for(let i of repeatIndex.slice(1))if(i!==repeatIndex[group])p[i]=0
  p[4]=0;p[86]=0
 }
 return renderPreview(r,p,seed,restricted,phones,solo&&group?undefined:cfg.wordStutters)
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
 const sampleKey=key==='vClass'?'vowel':key.startsWith('question')?'questionScope':key
 const examples=isTR()?turkishExamples[sampleKey]||(['numberTime','listVowel'].includes(key)?listeningExamples[key]:null):listeningExamples[sampleKey]
 let sampleIndex=0,neutral=false
 const auditionValues={commaTime:[160,220],numberTime:[150,200],sentenceTime:[150,190],paragraphTime:[155,185],
  rate:[80],ending:[5],reset:[-5],tailRatio:[65],asideVowel:[80,135],asidePitch:[-3,-1],
  commaVowel:[80,135],listVowel:[80,135],endVowel:[80,135],vowel:[80,135]}
 const trial=auditionValues[key],baseKey=key+'Max'
 let trialOn=false
 const hear=button('',()=>{trialOn=!trialOn;neutral=false;refresh()})
 const sample=button('',()=>{sampleIndex=(sampleIndex+1)%examples.length;offset=0;refresh()})
 const compare=button('',()=>{neutral=trialOn?false:!neutral;trialOn=false;refresh()})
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
 if(examples){controls.append(sample,compare);if(trial)controls.append(hear)}
 area.append(title,wave,controls,words,label);hint.append(area)
 function dispose(){turn++;clearTimeout(timer);stop();area.remove();hint.hidden=true;b.setAttribute('aria-expanded','false')}
 function refresh(delay=0){
  const id=++turn;clearTimeout(timer)
  start.disabled=examples?true:!buf;status.textContent=ui('Ses hazırlanıyor…','Rendering…')
  const tr=['Makinenin içinden sakin bir ses geçiyor.','Lale, masa, nehir, rota, yol, renk.','Ağaç, elma, ışık, ipek, orman, ördek, uçak, üzüm.','Kedi, taş, para, sinyal, çatı, zeytin.','Makine, radar, kalem, dere, zaman, telefon.','İnce, altın, açık, filtre, uzak, ortak.','Işık, buğday, deniz, kalem, zaman, sinyal.']
  const req=demoRequest(examples?.[sampleIndex]||(isTR()?tr[g]:samplesByGroup[g]))
  if(examples){
   sample.textContent=ui('Örnek ','Example ')+(sampleIndex+1)+' / '+examples.length
   sample.title=ui('Sonraki örnek','Next example')
   compare.textContent=trialOn?ui('Ayarıma dön','Back to my setting'):neutral?ui('Model','Baseline'):ui('Ayarım','My setting')
   compare.title=ui('Bu ayarı tek başına karşılaştır','Toggle only this parameter')
   compare.setAttribute('aria-pressed',String(!trialOn&&!neutral))
   req.paragraphEnd=key==='paragraphTime'
   if(trial){
    const unit=['ending','reset','asidePitch'].includes(key)?' st':'%'
    hear.textContent=ui('Dene ','Try ')+trial.join('–')+unit
    hear.title=ui('Sadece bu örneğe uygula','Audition only. Leaves your settings unchanged.')
    hear.setAttribute('aria-pressed',String(trialOn))
    if(trialOn){
     req.design[key]=trial[0]
     if(trial.length===2)req.design[baseKey]=trial[1]
    }
   }
   if(neutral){
    if(key.startsWith('question'))req.design.questionScope=0
    else{
     req.design[key]=base[key]
     if(key+'Max' in base)req.design[key+'Max']=base[key+'Max']
    }
   }
  }
  modeKey.textContent=solo?ui('Yalnız bu sıra','This row only'):ui('Tüm ayarlar','Full settings')
  modeKey.title=ui('Sıra ve profil arasında geç','Switch between row and profile')
  label.textContent=solo?ui('Diğer sıralar kapalı, en az ara 0 sn. Ses ve ünlü filtreleri korunur.','Other rows muted, gap 0 s. Phone and vowel filters still apply.'):ui('Tüm katman ayarların geçerli.','All your layer settings apply.')
  timer=setTimeout(async()=>{
   try{
    const hash=JSON.stringify(req)
    if(cacheKey!==hash){cacheKey=hash;pendingTake=obtainOne(req,-1)}
    const {r}=await pendingTake
    if(id!==turn)return
    const {buffer,starts,ticks,plan,p}=auditionBuffer(r,g,solo)
    const resume=!!source;stop();buf=buffer;offset=Math.min(offset,buf.duration)
    start.disabled=false
    status.textContent=(current||$('voice').value)+'  /  '+(g?get(key)+'%':groups[tab][0])
    count.textContent=ticks.length+' / '+r.m.length+ui(' kelimede tekrar',' words repeated')
    if(examples){
     const tr=r.tr
     const byKey=rows=>(rows||[]).filter(v=>v[2]===sampleKey)
     const show=rows=>rows.slice(0,4).map(v=>v[4]+' → '+v[5]+' ms').join(' · ')
     let detail=show(byKey(tr.gaps))||show(byKey(tr.vowels))
     if(key==='asidePitch')detail=tr.asides.map(v=>v[1]&&v[3]+' st').join(' · ')
     if(key==='ending'||key==='reset')detail=byKey(tr.boundaryPitch).map(v=>v[3]+' st').join(' · ')
     if(key==='tailRatio')detail=tr.vowelTail?tr.vowelTail[1]+' → '+tr.vowelTail[2]+' ms':ui('Ek kuyruk yok','No added tail')
     if(key==='rate')detail=req.design.rate+'%'
     count.textContent=detail||''
     status.textContent=(trialOn?ui('Deneme','Trial'):neutral?ui('Model','Baseline'):ui('Ayarım','My setting'))+' · '+(current||draftName||$('voice').value)
     label.textContent=muted.has(tab)?ui('Bu katman kapalı.','This layer is muted.'):key==='paragraphTime'?ui('Paragrafın sonu tek başına çalınır.','This take plays the paragraph ending on its own.'):ui('Model, yalnızca bu ayarı sıfırlar. Ayarım, seçtiğin değeri çalar.','Baseline resets just this control. My setting uses your chosen value.')
     if(trialOn&&!muted.has(tab))label.textContent=ui('Bu deneme profilini değiştirmez.','Trial for this sample only. Your settings are unchanged.')
     if(key==='tailRatio'&&!tr.deess)label.textContent+=ui(' Tıslama saptanmadı.',' No hiss detected.')
    }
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
    if(examples)offset=0
    if(resume)begin();else draw()
    if(!delay)hint.parentElement.scrollIntoView({block:'nearest'})
   }catch(e){if(id===turn){cacheKey=null;stop();start.disabled=true;status.textContent=e.message;count.textContent=''}}
  },delay)
 }
 function symbolic(s){return Array.from(s,symbol).join('')}
 demo={refresh(delay){trialOn=neutral=false;refresh(delay)},dispose,stop,hint}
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
  $('aidState').textContent=(current||$('voice').value)+' · '+r.m[0][10]
  external=auditionPlay(buffer,0,()=>{if(ticket===aidTicket)stopVowels()})
 }catch(e){if(ticket===aidTicket){stopVowels();$('aidState').textContent=e.message}}
}

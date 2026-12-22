'use strict'
// The workspace changes the view. The studio owns voices, history and audio.
let workspace='design',showWords=true
const trialKey=()=>isTR()?'melt.try.tr':'melt.try.en'
const trial=()=>reading?null:sessionStorage.getItem(trialKey())
function changeWorkspace(view){
 workspace=view==='inbox'?'inbox':'design'
 for(const name of ['design','inbox'])$(name+'Tab').setAttribute('aria-pressed',String(name===workspace))
 $('inboxPanel').hidden=view!=='inbox'
 $('scriptMenu').open=false
 refreshLine()
}
function refreshLine(){
 const field=$('tryText'),draft=trial()
 const locked=!!reading
 const transcript=locked||showWords||(playing&&document.activeElement!==field)
 $('phrase').hidden=!transcript
 field.hidden=transcript
 $('textToggle').hidden=locked
 $('textToggle').textContent=transcript?ui('Düzenle','Edit'):ui('Kelimeler','Words')
 $('restoreScript').hidden=draft===null
 $('restoreScript').title=ui('Deneme metnini bırak. Saklamak için bölüm menüsünden Metni düzenle ve Uygula’yı seç.','Discard trial text. To keep it, choose Edit text in the chapter menu, then Apply.')
 $('restoreScript').textContent=ui('Bu sekmede · Metne dön','Tab only · Back to script')
 refreshChapter()
 if(document.activeElement!==field&&passages.length){
  field.value=draft??passages[part]?.text??''
  if(!transcript)fitLine()
 }
}
function fitLine(){
 const el=$('tryText')
 el.style.height='auto'
 el.style.height=el.scrollHeight+2+'px'
}
function preferredFlow(){
 const saved=localStorage.meltFlow
 return ['repeat','once'].includes(saved)?saved:'next'
}
function installFlow(){
 delete $('flow').querySelector('summary').dataset.mode
 const choices={
  next:[ui('Kesintisiz','Continuous'),''],
  repeat:[ui('Pasaj','Passage'),ui('Bu pasajı tekrarla.','Repeat this passage.')],
  once:[ui('Bir kez','Once'),ui('Bu pasajdan sonra dur.','Stop after this passage.')]
 }
 for(const button of $('flow').querySelectorAll('button')){
  const key=button.dataset.flow
  const label=document.createElement('span'),note=document.createElement('small')
  label.textContent=choices[key][0];note.textContent=choices[key][1]
  button.replaceChildren(button.querySelector("svg"),label,note)
  button.onclick=()=>{
   flow=key
   if(!reading)localStorage.meltFlow=key
   selection=null;syncFlow()
   $('flow').open=false;$('flow').querySelector('summary').focus()
  }
 }
}
function refreshFlow(){
 const menu=$('flow'),summary=menu.querySelector('summary')
 menu.hidden=!!selection
 if(menu.hidden)menu.open=false
 const chosen=menu.querySelector('[data-flow="'+flow+'"]')
 if(!chosen||!chosen.querySelector('small'))return
 menu.querySelector('[data-flow=next] small').textContent=reading?
  ui('Metni sonuna kadar oku.','Read to the end of this text.'):ui('Sonraki pasajı oku, sonda başa dön.','Read on and loop the script.')
 summary.title=chosen.querySelector('small').textContent
 if(summary.dataset.mode===flow)return
 summary.dataset.mode=flow
 for(const button of menu.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===chosen))
 const label=chosen.querySelector('span').textContent
 summary.replaceChildren(chosen.querySelector('svg').cloneNode(true),label)
 summary.setAttribute('aria-label',ui('Dinleme sırası, ','Playback mode, ')+label)
}
function installWorkspace(){
 installFlow()
 for(const name of ['design','inbox'])$(name+'Tab').onclick=()=>changeWorkspace(name)
 const field=$('tryText')
 $('textToggle').onclick=()=>{
  showWords=!field.hidden
  if(!showWords)pause()
  refreshLine()
  if(!field.hidden)field.focus()
 }
 function setTrial(text){
  const parts=text===null?null:MeltSpeech.passages(text)
  if(parts&&!parts.length){field.setCustomValidity(ui('Harf veya sayı gir','Include a word or number'));return}
  const back=trialKey()+'.part'
  if(text!==null&&trial()===null)sessionStorage[back]=part
  pause()
  if(text===null)sessionStorage.removeItem(trialKey())
  else sessionStorage.setItem(trialKey(),text)
  passages=parts||readScript()
  priorParts.clear();rehydrate=null;fillPassages()
  switchPart(text===null?limit(Number(sessionStorage[back])||0,0,passages.length-1):0,text===null?0:390)
 }
 field.oninput=()=>{
  fitLine()
  if(!field.value.trim()){pause();field.setCustomValidity(ui('Metin gir','Enter some text'));return}
  field.setCustomValidity('')
  setTrial(field.value)
 }
 field.onblur=()=>{if(!field.validity.valid){field.setCustomValidity('');refreshLine()}}
 field.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
   e.preventDefault()
   if(!field.reportValidity())return
   field.blur();showWords=true;play()
  }
 }
 $('openText').onclick=()=>$('readNow').click()
 $('restoreScript').onclick=()=>{setTrial(null);showWords=true;refreshLine()}
 window.addEventListener('resize',()=>{if(!field.hidden)fitLine()})
 for(const menu of [$('useMenu'),$('scriptMenu'),$('flow')]){
  document.addEventListener('click',e=>{
   if(!menu.contains(e.target)||e.target.closest('button:not(#groupSpan)'))menu.open=false
  })
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus()}
  })
 }
 $('compare').onclick=()=>{
  const show=$('comparisons').hidden
  $('comparisons').hidden=!show
  $('compare').setAttribute('aria-expanded',String(show))
  if(!show&&mode==='a')compare('b')
 }
 installTimeline()
 const analysis=on=>{
  $('analysisPanel').hidden=!on
  $('analysis').setAttribute('aria-expanded',String(on))
  document.body.classList.toggle('analysis',on)
  $('probe').hidden=true
  rev++
 }
 $('analysis').onclick=()=>{
  analysis($('analysisPanel').hidden)
  localStorage.meltAnalysis=$('analysisPanel').hidden?'off':'on'
 }
 analysis(localStorage.meltAnalysis==='on')
 $('browse').onclick=()=>{
  $('library').hidden=!$('library').hidden
  $('browse').setAttribute('aria-expanded',String(!$('library').hidden))
  if(!$('library').hidden)paintLibrary()
 }
 $('closeLibrary').onclick=()=>$('browse').click()
 $('layerList').onclick=()=>{
  const expanded=$('order').classList.toggle('expanded')
  $('layerList').setAttribute('aria-expanded',String(expanded))
 }
 $('buildUp').onclick=()=>{
  // Use the same bypass flags as the switches. Leave the resonance switch alone.
  const off=!mainStages.some(layerActive)
  for(const i of mainStages)if(off)muted.delete(i);else muted.add(i)
  if(off&&!stutterActive()){enableStutter();modify(true);return}
  if(tab===7)panel()
  audition()
 }
 changeWorkspace('design')
}
// Audition through the existing player. The picker still handles draft restoration.
function paintLibrary(){
 const picker=$('profiles'),box=$('cast')
 box.replaceChildren()
 for(const option of [...picker.options].slice(1)){
  const id=option.dataset.voice
  const p=id?installed()[id]:JSON.parse(localStorage.land8||'{}')[option.value]
  if(!p)continue
  const card=button('',()=>{
   picker.selectedIndex=option.index
   picker.onchange()
   restartAudition()
  })
  const detail=(p.engine==='glados'?'VITS':p.voice)+' · '+(id?ui('Yerel','Local'):ui('Tarayıcı','Browser'))
  card.append(node('strong',option.textContent),node('small',detail))
  card.setAttribute('aria-pressed',String(option.selected))
  box.append(card)
 }
 box.append(button(ui('+ Yeni tasarım','+ New design'),()=>{picker.selectedIndex=0;picker.onchange();$('closeLibrary').click()}),
  button(ui('JSON aç','Import JSON'),()=>$('importVoice').click()))
}
function restartAudition(){
 // Do not hear the previous voice while the next one is still rendering.
 loaded=null;pos=left=0;zoom=1;selection=drag=null;waitEnd=false;rehydrate=null;loop=flow==='repeat'
 work?.port.postMessage({running:false})
 $('phrase').textContent=passages[part].text
 $('time').textContent='…';events=[];rev++
 request(0);play()
}
function referenceName(){
 return $('reference').selectedOptions[0]?.textContent||ui('Kaynak','Source')
}
function listeningTo(){
 return mode==='a'?referenceName():ui('Tasarımım','My version')
}
function refreshChapter(){
 if(!passages.length)return
 const section=passages[part]?.section
 const label=section||ui('Pasaj','Passage')
 $('chapterTitle').textContent=label+'  ·  '+(part+1)+' / '+passages.length
 $('chapterTitle').title=passages[part]?.text||''
 $('groupSpan').textContent=singlePassage?ui('Pasajları birleştir','Group passages'):ui('Tek pasaj','Single passage')
}
function configureComparison(reset){
 const picker=$('reference'),before=picker.selectedOptions[0]
 const saved=savedDesign()
 const first=new Option(ui('Kaynak','Source'),'')
 first.dataset.source='true'
 picker.replaceChildren(first)
 if(saved){
  const choice=new Option(ui('Kayıtlı sürüm','Saved version'),'@saved')
  choice.dataset.saved='true';picker.add(choice)
 }
 // Re-select by kind as a personal character can have the same name as a local ID.
 return ()=>{
  const match=!reset&&before&&[...picker.options].find(o=>o.value===before.value&&
   ['voice','source','saved'].every(k=>o.dataset[k]===before.dataset[k]))
  if(match)match.selected=true
  else picker.selectedIndex=saved?1:0
  if(!$('library').hidden)paintLibrary()

 }
}
function comparisonProfile(option){
 if(option.dataset.saved)return savedDesign()
 if(option.dataset.source)return null
 return option.dataset.voice?installed()[option.value]:JSON.parse(localStorage.land8||'{}')[option.value]
}
function updateWorkspace(){
 const local=publishedId&&installed()[publishedId]
 $('destination').textContent=local?ui('Yerel ses','Local voice')+'  /  '+publishedId:
  current?ui('Bu tarayıcıda','In this browser'):reading?.id?reading.voice:ui('Kaydedilmemiş tasarım','Unsaved design')
 $('renameProfile').hidden=!current
 $('deleteVoice').disabled=!current
 $('copy').textContent=ui('Kopya oluştur','Save a copy')
 if(!$('save').disabled)$('save').textContent=local?ui('Yerel sesi güncelle','Update local voice'):ui('Karakteri kaydet','Save character')
 const silent=!mainStages.some(layerActive)
 $('buildUp').textContent=silent?ui('Tümünü aç','All on'):ui('Tümünü kapat','All off')
 $('buildUp').title=silent?ui('Yedi katmanı aç','Enable the seven layers'):ui('Katmanları kapat, sonra tek tek aç. Ayarlar korunur.','Start without layers, then switch them on one at a time. Settings stay intact.')
 $('buildNote').hidden=!silent
 $('buildNote').textContent=ui('Katmanları sırayla açıp etkilerini dinle.','Switch on a layer to hear what it adds.')
 $('a').textContent=referenceName()
 $('a').title=ui('Dinle · ','Hear · ')+referenceName()
 $('compareHint').textContent=mode==='a'?ui('Ayarlar tasarımını değiştirir.','Controls edit your version.'):ui('İki sürüm arasında geçiş yap.','Switch versions to hear the difference.')
 if(mode==='a'){$('comparisons').hidden=false;$('compare').setAttribute('aria-expanded','true')}
 $('compare').classList.toggle('hearing',mode==='a')
 const source=mode==='a'&&!reference
 $('usingVoice').textContent=source?ui('Kaynak yalnızca ses olarak indirilebilir.','Source is a WAV preview only.'):listeningTo()
 $('exportVoice').disabled=$('studio').disabled=source
 $('deleteVoice').hidden=!current||mode==='a'
 refreshChapter()
 $('loop').hidden=!selection
 refreshFlow()
 refreshDirection()
 $('wordStutter').disabled=!loaded||mode!=='b'
 $('wordStutter').textContent=ui('Takılma','Stutter')
 $('wordStutter').title=mode==='a'?ui('Önce tasarımına dön.','Switch to your design first.'):ui('Seçili heceye veya çalma konumuna uygula. Kelimeye sağ tıklayabilirsin.','Choose a syllable at the selection or playhead. You can also right-click a word.')
 $('reference').title=$('reference').selectedOptions[0]?.textContent||''
 $('resNote').hidden=tab!==5||!muted.has(6)||muted.has(5)
 $('layerList').setAttribute('aria-expanded',String($('order').classList.contains('expanded')))
 $('layerList').textContent=ui('Katmanlar','Layers')+' · '+mainStages.length+' ▾'
 $('editor').dataset.tab=tab
 $('editor').classList.toggle('mutedLayer',muted.has(tab))

}
function layerFocus(){
 const copy=[
  ui('Ses nerede yükselsin veya insin?','Shape the rise and fall of each word.'),
  ui('Bir notadan diğerine geçişi ayarla.','Choose how the voice moves between notes.'),
  '',
  ui('Konuşma hızını, vurguları ve durakları ayarla.','Set the pace, stretch vowels and shape pauses.'),
  ui('Ritim kaynağı değişse de tını aynı kalır. Tınıyı aşağıda karıştır.','Changing the rhythm voice keeps your timbre. Blend voices below to change the sound.'),
  ui('Makine sesini konuşmaya karıştır.','Blend a machine tone into the speaking voice.'),
  ui('Makine sesindeki ünlüleri ve tizleri biçimlendir.','Shape vowels and high frequencies in the machine tone.'),
  ui('Hangi heceler ne sıklıkta tekrarlansın?','Choose which sounds repeat and how often.'),
  ui('Rengi, yankıyı ve mekânı ayarla.','Shape the tone, echoes and room sound.')
 ]
 if(tab===0)copy[0]=cfg.scope===5
  ?ui('Basamak, uygun sözcüğü ilk vurguda böler. İniş / çıkış, iki nota arasındaki farktır.','Step splits eligible words at first stress. Down / up sets the distance between the two notes.')
  :ui('İniş / çıkış için perde merkezini Basamak yap.','For Down / up, choose Step under Pitch centre.')
 $('purpose').textContent=copy[tab]
 // Keep all controls and their input handlers in a single DOM tree.
 const area=$('fields')
 if(![0,1,3,8].includes(tab)||!area.querySelector('.banks'))return
 const focus={0:['scope','jump','follow','center','span','questionScope'],1:['carry','inertia','stairs'],3:['rate','vClass','vowel'],8:['p18','p19','p15']}[tab]
 const primary=node('div','','primaryFields')
 const more=node('details','','fineTune'),caption=node('summary',ui('Ayrıntılı ayarlar','Fine tuning'))
 const key='melt.fine.'+tab
 more.open=sessionStorage[key]==='yes'
 more.ontoggle=()=>{if(more.isConnected)sessionStorage[key]=more.open?'yes':'no'}
 for(const k of focus){
  const field=area.querySelector('[data-key="'+k+'"]')
  if(field)primary.append(field)
 }
 for(const bank of area.querySelectorAll('.bank'))if(!bank.querySelector('.field,.seedrow'))bank.remove()
 for(const pair of area.querySelectorAll('.banks'))if(!pair.querySelector('.bank'))pair.remove()
 more.append(caption,...area.childNodes)
 area.append(primary,more)
}
// Reuse the same sample buffers, time scale and selection used by the analyzer.
const waveformPeaks=new WeakMap()
function compactWave(g,x,w,h,X,span){
 const wet=settings()[11]/100
 const offset=Math.floor(left*x.sampleRate),unit=span*x.sampleRate/w
 let peaks=waveformPeaks.get(x)
 if(!peaks||peaks.unit!==unit||peaks.offset!==offset||peaks.width!==w||peaks.wet!==wet){
  const a=x.getChannelData(0),b=x.getChannelData(1)
  peaks={unit,offset,width:w,wet,values:[]}
  let zone=0
  const zones=loaded.zones||[]
  for(let i=0;i<w;i+=4){
   let peak=0
   const end=Math.min(a.length,offset+Math.floor((i+4)*unit))
   for(let j=offset+Math.floor(i*unit);j<end;j+=3){
    while(zones[zone]?.hi<=j)zone++
    const amount=zones[zone]?.lo<=j?zones[zone].p[11]/100:wet
    peak=Math.max(peak,Math.abs(a[j]*(1-amount)+b[j]*amount))
   }
   peaks.values.push(Math.min(.94,Math.sqrt(peak)*1.22))
  }
  waveformPeaks.set(x,peaks)
 }
 const playhead=X(pos)
 const region=drag?[drag.from,drag.to]:selection
 if(region){g.fillStyle='#85dbc229';g.fillRect(X(region[0]),0,X(region[1])-X(region[0]),h)}
 for(let i=0;i<w;i+=4){
  const size=Math.max(1.5,h*peaks.values[i/4])
  g.fillStyle=i<playhead?'#ffaf7a':region&&i>=X(region[0])&&i<X(region[1])?'#99dece':'#84919f'
  g.fillRect(i,(h-size)/2,2.2,size)
 }
 if(tab===7)for(const e of events){g.fillStyle='#ff98b7';g.fillRect(X(e.at),0,2,h)}
 g.fillStyle='#ffb17c';g.fillRect(playhead,0,1.6,h)
}

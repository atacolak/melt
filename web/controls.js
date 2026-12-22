'use strict'
let singlePassage=localStorage.meltIsolate==='yes'
const scriptKey=()=>isTR()?'meltReadingTR28':'meltScriptEN'
const lexKey=()=>isTR()?'meltLexTR27':'meltLex13'
const quoteKey=()=>isTR()?'meltQuotesTR28':'meltQuotes14'
const sourceBook=()=>isTR()?MeltSpeech.library.tr:english
// Temporary readings use the studio transport without replacing its saved script.
let reading=null
function scriptSettings(){
 if(reading)return reading.options
 return {lex:parseLex(localStorage[lexKey()]||''),quote:localStorage[quoteKey()]||(isTR()?'pause':'literal'),numbers:localStorage.meltNumbers14||'auto'}
}
function readStatus(){
 refreshLine()
 $('readingStatus').hidden=!reading
 if(!reading)return
 $('skipRead').hidden=!reading.id||!!reading.finished
 const source=reading.id?(reading.sender||ui('Etiketsiz','Unlabelled'))+' · '+reading.voice+(reading.finished?ui(' · Bitti',' · Finished'):''):ui('Geçici okuma','Temporary reading')
 $('readLabel').textContent=source+'   ·   '+ui('Pasaj ','Passage ')+(part+1)+' / '+passages.length+'   ·   '+ui('Kayıtlı metin değişmedi','Saved script unchanged')
}
function readScript(){
 if(reading)return MeltSpeech.passages(reading.text)
 const s=trial()||localStorage[scriptKey()]
 return s?MeltSpeech.passages(s):sourceBook()
}
function parseLex(s){
 const result={}
 for(const row of s.split('\n')){
  if(!row.trim())continue
  const i=row.indexOf('='),k=row.slice(0,i).trim(),v=row.slice(i+1).trim()
  if(i<1||!k||!v||v.length>80||k.length>50)throw Error(ui('Sözlük biçimi · terim = okunuş','Dictionary format · term = pronunciation'))
  result[k]=v
 }
 if(Object.keys(result).length>24)throw Error(ui('En fazla 24 terim','Up to 24 entries'))
 return result
}
function installControls(){
 // Bind only built-in dialog labels. User names, scripts and dictionary entries are never translated.
 const nodes=document.createTreeWalker($('readings'),NodeFilter.SHOW_TEXT)
 while(nodes.nextNode()){
  const n=nodes.currentNode,pair=pairedLabels.get(n.nodeValue)
  if(pair)fixedLabels.push(on=>n.nodeValue=pair[+on])
 }
 captureWords=false;pairedLabels.clear()
 $('language').onclick=()=>{
  changeLanguage();installFlow()
  groups.splice(0,groups.length,...MeltLayers.buildGroups())
  combinations.splice(0,combinations.length,...makeCombinations())
  modes.splice(0,modes.length,...makeModes())
  $('order').replaceChildren()
  $('pronounce').textContent=ui('Telaffuz','Pronunciation')
  $('readings').setAttribute('aria-label',$('pronounce').textContent)
  $('play').textContent=playing?ui('Ⅱ Duraklat','Ⅱ Pause'):ui('▶ Dinle','▶ Play')
  $('pieces').setAttribute('aria-label',ui('Pasajlar','Passages'))
  if(loaded&&!rendering)$('runstate').textContent=listeningTo()+ui(' · canlı',' · live')
  fillPassages();list();panel();report();isolation();readStatus();Inbox.paint();persist()
 }
 function isolation(){
  refreshChapter()
  $('groupSpan').setAttribute('aria-pressed',String(singlePassage))
  $('groupSpan').title=singlePassage?ui('Pasajları birleştir','Group adjacent passages'):ui('Tek pasajı dinle','Isolate this passage')
 }
 $('groupSpan').onclick=()=>{
  singlePassage=!singlePassage;localStorage.meltIsolate=singlePassage?'yes':'no';isolation()
  priorParts.clear();switchPart(part)
 }
 isolation()
 $('retake').onclick=()=>{
  cfg.seed=crypto.getRandomValues(new Uint32Array(1))[0]>>>1;seed=cfg.seed
  modify(true)
 }
 const input=$('readingText'),dialog=$('readingBox')
 const original=()=>MeltSpeech.original(isTR())
 const scriptParts=()=>input.value.length>60000?[]:input.value.trim()===original()?sourceBook():MeltSpeech.passages(input.value)
 const help=()=>$('applyScript').hidden
  ?ui('Ctrl + Enter ile bir kez oku. Kayıtlı metin değişmez.','Ctrl + Enter plays once and keeps your saved script.')
  :ui('Sesli oku, bu metni bir kez çalar. Uygula, tarayıcıdaki metni değiştirir.','Read aloud plays once. Apply replaces the script saved in this browser.')
 let pendingPreview=0,generation=0
 function changed(){
  const parts=scriptParts()
  $('readingInfo').textContent=parts.length+ui(' pasaj',parts.length===1?' passage':' passages')+' · '+input.value.length.toLocaleString(en?'en':'tr')+' / '+(60000).toLocaleString(en?'en':'tr')
  const splits=parts===sourceBook()?0:parts.slice(1).filter(p=>!p.p).length
  if(parts.length>1&&splits)$('readingInfo').textContent+=' · '+splits+ui(' otomatik bölme',splits===1?' automatic split':' automatic splits')
  $('scriptHelp').textContent=input.value.length>60000?ui('Metin çok uzun. En fazla 60.000 karakter.','Text too long. Limit is 60,000 characters.'):help()+' '+ui('Kısa satırlar birlikte okunur. Boş satırlar ve cümle sonları geçiş için tercih edilir.','Short lines read together. Blank lines and sentence ends are preferred breaks.')
  $('applyScript').disabled=$('readScriptNow').disabled=!parts.length
  clearTimeout(pendingPreview)
  const id=++generation
  $('spokenPreview').textContent=$('phonePreview').textContent=''
  if(!parts.length||!$('advancedText').open)return
  pendingPreview=setTimeout(async()=>{
   try{
    const req={...speechOptions(),preview:true,text:parts[0].text,quote:$('quoteMode').value,numbers:$('numMode').value,lex:parseLex($('lex').value)}
    const resp=await fetch('/take',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req)})
    if(!resp.ok)throw Error(renderMessage(await resp.text()))
    const x=await resp.json()
    if(id!==generation)return
    $('spokenPreview').textContent=x.text
    $('phonePreview').textContent=x.phonemes
   }catch(e){if(id===generation)$('spokenPreview').textContent=e.message}
  },240)
 }
 function openScript(fresh){
  pause()
  const options=scriptSettings()
  input.value=fresh?'':reading?.text??trial()??localStorage[scriptKey()]??original()
  $('scriptTitle').textContent=(fresh?ui('Metin okut','Read aloud'):ui('Okuma metni','Script'))+' · '+(current||draftName||$('voice').value)
  $('quoteMode').value=options.quote
  $('numMode').value=options.numbers
  $('lex').value=Object.entries(options.lex).map(([k,v])=>k+' = '+v).join('\n')
  $('advancedText').open=false
  $('applyScript').hidden=fresh
  changed();dialog.showModal()
  const offset=fresh?0:passages.slice(0,part).reduce((a,b)=>a+b.text.length+1,0)
  input.focus();input.setSelectionRange(offset,offset)
 }
 $('editText').onclick=()=>openScript(false)
 $('readNow').onclick=()=>openScript(true)
 $('openTxt').onclick=()=>$('txtFile').click()
 $('txtFile').onchange=async()=>{
  const file=$('txtFile').files[0]
  if(!file)return
  $('txtFile').value=''
  try{
   if(file.size>240000)throw Error(ui('En fazla 60.000 karakter.','Limit is 60,000 characters.'))
   const text=await file.text()
   if(!dialog.open)return
   input.value=text;changed();input.focus()
  }catch(e){$('scriptHelp').textContent=e.message}
 }
 input.onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){
   e.preventDefault()
   if(!$('readScriptNow').disabled)$('readScriptNow').click()
  }
 }
 $('exitRead').onclick=()=>{
  if(!reading)return
  pause()
  const back=reading.back
  if(reading.id)Inbox.disable()
  if(back?.mode){Inbox.restore(back);return}
  changeWorkspace('design')
  reading=null
  if(!back){location.replace('/');return}
  passages=readScript();priorParts.clear();flow=back.flow;rehydrate=back
  fillPassages();switchPart(Math.min(back.part,passages.length-1))
 }
 $('readingForm').oninput=changed;$('advancedText').ontoggle=changed
 $('readingCancel').onclick=()=>dialog.close()
 dialog.onclose=()=>{generation++;clearTimeout(pendingPreview)}
 for(const [key,fn] of Object.entries({
  blankText:()=>'',fromHere:()=>passages[part].text,originalText:original,
  sampleText:()=>isTR()?MeltSpeech.examples:'Hello, this is Serona.\nThe machine pauses, then answers in a different voice.'
 }))$(key).onclick=()=>{input.value=fn();changed();input.focus()}
 $('readingForm').onsubmit=e=>{
  e.preventDefault()
  try{
   const parts=scriptParts(),text=input.value.trim()
   if(!parts.length)return
   const lex=parseLex($('lex').value)
   if(e.submitter===$('readScriptNow')||$('applyScript').hidden){
    const back=reading?reading.back:{part,flow,pos,selection,zoom,left,follow}
    const fromAgent=reading?.id&&!$('applyScript').hidden
    if(!fromAgent)Inbox.disable()
    const source=fromAgent?{id:reading.id,sender:reading.sender,voice:reading.voice,profile:reading.profile}:{}
    reading={text,back,...source,options:{lex,quote:$('quoteMode').value,numbers:$('numMode').value}}
    passages=parts;flow='next';rehydrate=null;mode='b';priorParts.clear()
    changeWorkspace('design');dialog.close();fillPassages();switchPart(0);play()
    return
   }
   sessionStorage.removeItem(trialKey())
   const unchanged=text===(localStorage[scriptKey()]||original())
   if(text===original())localStorage.removeItem(scriptKey())
   else localStorage[scriptKey()]=text
   localStorage[lexKey()]=$('lex').value
   localStorage[quoteKey()]=$('quoteMode').value
   localStorage.meltNumbers14=$('numMode').value
   if(reading?.id){Inbox.disable();history.replaceState(null,'','/')}
   reading=null;rehydrate=null
   dialog.close();passages=parts;priorParts.clear();fillPassages();switchPart(unchanged?Math.min(part,parts.length-1):0)
  }catch(err){$('scriptHelp').textContent=err.message}
 }
 installAPI()
 installMixer()
}
async function writeVoice(id,profile,revision,controlsOnly=false){
 const r=await fetch('/v1/voices',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,profile,revision,controlsOnly})})
 const data=await r.json()
 if(r.status===409)throw Error(ui('Bu ses başka yerde değişti. Taslağın duruyor. Kopya oluştur ile koruyabilirsin.','Voice changed elsewhere. Your edits are still here. Choose Save a copy to keep your edits.'))
 if(!r.ok)throw Error(data.error.message)
 const {lex,quote,numbers,style,...controls}=profile
 installed()[id]=controls
 MeltSpeech.library.voiceRevisions[id]=data.revision
 if(id===MeltSpeech.library.defaultVoice)MeltSpeech.library.starter=controls
 if(publishedId===id){
  summary()
  rememberControls({...snapshot(),chosen:{...chosen},pitchBefore04})
 }
 list();summary();persist()
 return data
}
async function saveInstalledVoice(id){
 if(savingVoices.has(id))return
 savingVoices.add(id);summary()
 try{
  await writeVoice(id,{...snapshot(),name:installed()[id].name},MeltSpeech.library.voiceRevisions[id],true)
 }catch(e){alert(e.message)}
 finally{savingVoices.delete(id);summary()}
}
function installAPI(){
 const dialog=$('connect'),field=$('voiceId'),status=$('publishStatus')
 let available=[]
 const selected=()=>available.find(v=>v.id===field.value)
 const targetName=()=>mode==='b'?current||draftName:reference?.name||($('reference').selectedOptions[0]?.dataset.saved?current:referenceName())
 const targetId=()=>mode==='b'||$('reference').selectedOptions[0]?.dataset.saved?publishedId:$('reference').selectedOptions[0]?.dataset.voice
 const proposedId=()=>targetId()||(targetName()||'voice').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'voice'
 function update(){
  const id=field.value,prev=selected()
  $('publishButton').textContent=prev?ui('Sesi güncelle','Update voice'):ui('API’ye aktar','Use for API')
  $('linkInfo').textContent=publishedId===id?ui('Kaydet, bu sesi stüdyoda ve ajanlarda günceller. Buradan metin okuma ayarlarını da aktarabilirsin.','Save updates this voice for Studio and agents. Update here to include script settings too.'):ui('Tasarımının bir kopyasını yerel ajanlara açar. Sonraki düzenlemeler otomatik aktarılmaz.','Use this version in local apps and agents. Later edits stay in the studio until you update the voice.')
  $('cliCall').textContent=field.checkValidity()?'./melt-tts --voice '+id+' --url '+location.origin+'/v1/audio/speech -o speech.wav "'+(isTR()?'Hazırım.':'Signal received.')+'"':''
  $('snippet').textContent=field.checkValidity()?'curl -fsS '+location.origin+'/v1/audio/speech \\\n  -H "Content-Type: application/json" \\\n  -d '+String.fromCharCode(39)+JSON.stringify({model:'melt',voice:id,input:isTR()?'Hazırım.':'Signal received.',response_format:'wav'})+String.fromCharCode(39)+' \\\n  -o speech.wav':''
  status.textContent=ui('Yerel sesler · ','Local voices · ')+available.map(v=>v.id).join(', ')
 }
 $('studio').onclick=async()=>{
  field.value=proposedId()
  $('deleteVoice').disabled=!current
  $('publishButton').disabled=true;dialog.showModal();update()
  try{
   available=(await (await fetch('/v1/voices',{cache:'no-store'})).json()).voices
   $('publishButton').disabled=false;update()
  }catch(e){status.textContent=e.message}
 }
 field.oninput=update
 $('disconnect').onclick=()=>dialog.close()
 $('copyCall').onclick=async()=>{
  try{await navigator.clipboard.writeText($('snippet').textContent);status.textContent=ui('Kopyalandı','Copied')}
  catch(e){status.textContent=e.message}
 }
 // Use the same version, repeat seed and text settings that the player renders.
 const profile=()=>{
  const p=snapshot()
  if(mode==='a'&&reference){
   const {cfg,mix,voice,muted=[],phones=[],seed=p.seed,restricted=p.restricted}=reference
   Object.assign(p,MeltSpeech.fields(MeltSpeech.mode(reference)),{voice,muted,phones,seed,restricted,synthesis:cfg,values:mix})
  }
  return {...p,name:targetName()||field.value,...scriptSettings()}
 }
 $('publish').onsubmit=async e=>{
  e.preventDefault()
  const prev=selected(),id=field.value,submitted=profile()
  if(prev&&!confirm(id+ui(' adlı API sesi güncellensin mi?',' · replace the current API snapshot?')))return
  $('publishButton').disabled=true
  try{
   const data=await writeVoice(id,submitted,prev?.revision)
   available=available.filter(v=>v.id!==id).concat(data)
   update();status.textContent=id+ui(' · API hazır',' · ready for API calls')
  }catch(e){status.textContent=e.message}finally{$('publishButton').disabled=false}
 }
 $('exportVoice').onclick=()=>{
  field.value=proposedId()
  const a=node('a',''),p=profile()
  delete p.lex
  a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}))
  a.download=(field.value||'melt')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 $('importVoice').onclick=()=>$('voiceFile').click()
 $('voiceFile').onchange=async()=>{
  try{
   const f=$('voiceFile').files[0]
   if(!f||f.size>64000)throw Error('Invalid size')
   const p=JSON.parse(await f.text()),names=MeltSpeech.voicesFor(MeltSpeech.mode(p))
   if(!names.includes(p.voice)||!Array.isArray(p.values)||p.values.length!==defaults.length||!p.values.every(Number.isFinite)||
     !Array.isArray(p.muted)||!p.muted.every(MeltLayers.validLayer)||!p.synthesis||!MeltLayers.validWordStutters(p.synthesis.wordStutters,p.language)||!Number.isInteger(p.seed)||
     (p.language==='tr'&&!MeltSpeech.library.tr.length))throw Error(ui('Uyumsuz profil','Incompatible character'))
   const prior=captureDraft()
   dialog.close();if(!$('library').hidden)$('closeLibrary').click()
   showDraft({...p,current:'',publishedId:'',part, draftName:String(p.name||f.name).slice(0,64)})
   undoable(ui('İçe aktarıldı','Imported'),()=>showDraft(prior))
  }catch(e){$('err').textContent=e.message}
  $('voiceFile').value=''
 }
 $('deleteVoice').onclick=()=>{
  if(!current||!confirm(current+ui(' tarayıcıdan silinsin mi?',' · delete from this browser?')))return
  const db=JSON.parse(localStorage.land8||'{}')
  delete db[current];localStorage.land8=JSON.stringify(db)
  discardDraft('profile',current);draftName=current;current='';list();summary();persist();dialog.close()
 }
}

function installMixer(){
 $('closeMix').onclick=()=>$('mixDialog').close()
 $('mixer').onclick=()=>{
  const grid=$('mixGrid'),actions=$('mixActions')
  grid.replaceChildren();actions.replaceChildren()
  const render=()=>{
   grid.replaceChildren()
   const section=text=>{const box=node('section','');box.append(node('h3',text));grid.append(box);return box}
   function control(box,k,title,max,unit='%',min=0,step=1){
    const label=node('label',title),sel=Array.isArray(max),input=node(sel?'select':'input',''),out=node('output','')
    if(sel){for(const s of max)input.add(new Option(s));input.selectedIndex=mix[k]}
    else Object.assign(input,{type:'range',min,max,step,value:mix[k]})
    input.dataset.mix=k
    function refresh(){out.textContent=mix[k]+unit;paintRange(input)}
    input.oninput=()=>{
     if(k>=57&&k<=69)mix[70]=0
     set('p'+k,sel?input.selectedIndex:+input.value);refresh();modify(false,'p'+k)
    }
    input.onchange=()=>{if(k>=10&&k<=22&&mix[70])render()}
    label.append(input);if(!sel)label.append(out)
    refresh();box.append(label)
   }
   for(const offset of [0,47]){
    const box=section(offset?ui('Yankı kanalı','Echo bus'):ui('Ana kanal','Lead bus'))
    for(const [id,name,...args] of [
     [11,ui('Makine','Machine'),100],[10,ui('Perde','Pitch'),5,' st',-5,.1],[22,ui('Vurgu','Stress'),70],
     [12,ui('Parlaklık','Brightness'),60,'%',-40],[13,ui('Doygunluk','Saturation'),80],[14,ui('Bit azaltma','Bit reduction'),12,' bit'],
     [15,ui('Koro','Chorus'),65],[16,ui('Halka mod.','Ring mod'),90],[17,ui('Frekans','Frequency'),180,' Hz',4],
     [18,ui('Oda','Reverb'),65],[19,ui('Eko','Echo'),65],[20,ui('Gecikme','Delay'),640,' ms',40],[21,ui('Çıkış','Output'),160]
    ])control(box,id+offset,name,...args)
   }
   const time=section(ui('Ek sessizlik · eski mikser','Extra silence · legacy mixer')),echo=section(ui('Yankı olayları','Echo events'))
   control(time,23,ui('Süre','Timing'),[ui('Model','Model'),ui('Sabit','Fixed'),ui('Uyarlanır','Adaptive')])
   control(echo,37,ui('Konum','Placement'),en?['After sentence','On last word','Within speech','Start of sentence','Selection','Each word']:['Cümle sonu','Son kelime','Konuşma içi','Cümle başı','Seçim','Her kelime'])
   for(const [k,tr,eng,max,unit=' ms',min=0,step=1] of [
    [5,'Cümle','Sentence',1150,' ms',70],[24,'Uyarlama','Adaptation',100,'%'],[45,'Sapma','Variation',200],
    [6,'Virgül','Comma',420],[34,'Sayılar','Numbers',850],[7,'Vurgu öncesi','Pre-stress',100],[8,'Bekleme','Wait',340],[80,'Tek satır','Single line',900],
    [25,'Olasılık','Probability',100,'%'],[54,'Ara','Spacing',10,' s',0,.1],[52,'En az gecikme','Min delay',1000],[27,'En çok gecikme','Max delay',1000],
    [53,'En az seviye','Min level',90,'%'],[26,'En çok seviye','Max level',90,'%'],[28,'Kesit','Slice length',1150,' ms',60],
    [39,'Başlangıç','Start',900],[38,'Sapma','Variation',90,'%'],[31,'Kopyalar','Copies',4,'×',1],[30,'Uzaklık','Distance',100,'%'],
    [32,'Ana ses varken yankıyı kıs','Duck echo under lead',100,'%'],[71,'Giriş','Fade in',1200],[72,'Çıkış','Fade out',1200],[73,'Nadirlik','Rarity',100,'%']
   ])control([5,24,45,6,34,7,8,80].includes(k)?time:echo,k,ui(tr,eng),max,unit,min,step)
  }
  const listen=button('',()=>{playing?pause():play();listen.textContent=playing?'Ⅱ':'▶'})
  listen.textContent=playing?'Ⅱ':'▶'
  const mirror=button(ui('Yankıyı ana sese bağla','Link echo to lead'),()=>{mix[70]=1;for(let i=10;i<=22;i++)mix[i+47]=mix[i];modify(true);render()})
  const roll=button(ui('Olayları yeniden dağıt','Reshuffle events'),()=>{seed=crypto.getRandomValues(new Uint32Array(1))[0]>>>1;modify(true)})
  const presets=node('select','')
  presets.id='mixPresets'
  presets.add(new Option(ui('Mikser hazır ayarları','Mixer presets'),''));presets.options[0].disabled=true
  for(const s of (en?['Control','Archive','Orbit','Interruption','Mneme']:['Kontrol','Arşiv','Yörünge','Kesinti','Mneme']))presets.add(new Option(s))
  presets.onchange=()=>{
   const styles=[
    {0:4,5:310,11:92,15:2,16:2,18:5,25:18,26:24,29:3,31:1,33:-3.5},
    {0:7,5:580,11:75,15:9,18:18,25:62,26:42,27:320,28:860,29:-5,30:85,31:2,33:-1,35:1,36:0,41:0},
    {0:9,5:450,11:91,15:22,16:9,17:57,25:47,26:32,27:155,29:5,30:76,31:3,33:3},
    {0:32,1:10,2:85,3:12,4:2,11:96,14:5,16:13,17:32,25:32,26:38,27:90,28:210,29:-7,31:3,33:-5},
    {11:65,12:-5,13:25,18:20,21:67,6:34,34:390,35:2,36:1,41:1,40:1,29:0,37:1,25:58,26:45,27:105,38:28,31:1}
   ]
   mix=Object.assign(defaults.slice(),styles[presets.selectedIndex-1])
   mix[87]=mix[35];restricted=0;phones=[]
   modify(true);render()
  }
  actions.append(listen,presets,mirror,roll);render();$('mixDialog').showModal()
 }
 $('mixDialog').onclose=()=>{panel();persist()}
}

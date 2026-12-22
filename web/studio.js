'use strict'
const {groups,base,baseMix,keyset}=MeltLayers
const makeModes=()=>[ui("Kapalı","Off"),ui("Ünlüyü uzat","Stretch vowel"),ui("F0 kilidi","F0 lock"),ui("F0 tekrar","F0 repeat"),ui("ASR kilidi","ASR lock"),ui("ASR tekrar","ASR replay"),ui("Zarfı dondur","Freeze envelope"),ui("Dalga döngüsü","Wave loop"),ui("Gecikmiş ASR","Delayed ASR")]
const modes=makeModes()
const node=(name,txt,cls='')=>{let v=document.createElement(name);v.textContent=txt;v.className=cls;return v}
const button=(txt,fn,cls='')=>{let b=node('button',txt,cls);b.onclick=fn;return b}
const limit=(v,a,b)=>Math.max(a,Math.min(b,v)),codec=/^p\d+$/
const color=i=>['#ffad77','#ffad77','#f6ce87','#beafff','#beafff','#88dbc4','#88dbc4','#fa9ba9','#97c4f6'][i]
let rejected=[],gapRejects=[]
let reference=null
const lines = new Set(['model','design','osc','level','wave','marks'])
for(const b of document.querySelectorAll('[data-trace]')){
 const k=b.dataset.trace
 b.setAttribute('aria-pressed','true')
 b.onclick=()=>{
  if(lines.has(k))lines.delete(k);else lines.add(k)
  b.setAttribute('aria-pressed',String(lines.has(k)));rev++
 }
}
$('compact').onclick=()=>{
 const small=document.body.classList.toggle('slim')
 $('compact').setAttribute('aria-label',small?ui("Grafiği genişlet","Expand graph"):ui("Grafiği daralt","Collapse graph"))
}
$('why').onclick=()=>{
 $('guide').hidden=!$('guide').hidden
 $('why').setAttribute('aria-expanded',String(!$('guide').hidden))
}
function paintRange(el){
 if(!el||el.type!=='range')return
 el.style.setProperty('--fill',100*(Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))+'%')
}
function compare(id){
 mode=id
 const saved=comparisonProfile($('reference').selectedOptions[0])
 reference=saved?{...saved,...unpack(saved)}:null
 summary();request(0)
}
$('reference').onchange=()=>compare('a')
let zoomHold=0,flow='next',speed=1,zoom=1,left=0,follow=true,page=0,events=[],rev=0,offer,restoreOffer,advance=null,queued=null,waitEnd=false,preflight=null,navId=0,rehydrate=null
let cfg={...base},mix=baseMix.slice(),seed=4,restricted=0,phones=[],tab=0,mode='b',part=0,passages=[],current='',two=false,loop=false,selection=null,drag=null
let ctx,work,init,loaded,pos=0,playing=false,job=0,timer,rendering=false,pending=null,highlight=-1,external=null
const cache=new Map(),canvas=$('graph'),g=canvas.getContext('2d')
const fittedDefaults={rhythmAmount:100,levelEnd:0,pitchEnd:0,identityEnd:100,identity:100,wordTime:100,'fx.dynamics':0,'fx.formant':100,'fx.space':0,'fx.decayMs':700,'fx.early':0,'fx.reflectionMs':80,'fx.slap':0,'fx.slapMs':170}
function get(k){return k.startsWith('fx.')?cfg.acoustics[k.slice(3)]:codec.test(k)?mix[+k.slice(1)]:cfg[k]??fittedDefaults[k]}
function initial(k){if(k in fittedDefaults)return fittedDefaults[k];return codec.test(k)?baseMix[+k.slice(1)]:base[k]}
function set(k,v){
 if(k.startsWith('fx.')){cfg.acoustics={...cfg.acoustics,[k.slice(3)]:v};return}
 if(codec.test(k)){let j=+k.slice(1);mix[j]=v;if(mix[70]&&j>=10&&j<=22)mix[j+47]=v}
 else cfg[k]=v
}
function neutral(i){
 for(const k of extraKeys(i))delete cfg[k]
 if(i===4){delete cfg.identity;delete cfg.voicePrint}
 if(i===8)delete cfg.acoustics
 if(i===3)for(const k of MeltLayers.legacyTiming)delete cfg[k]
 if(i===7)cfg.mode=0
 for(let k of keyset(i))if(k!=='where')set(k,initial(k))
}
const {order}=MeltLayers,muted=new Set()
const mainStages=order.filter(i=>i!==6)
const parentStage=i=>i===6?5:i
function chooseStage(i){
 tab=i===2?3:i;page=0;panel();persist();rev++
 if(matchMedia('(max-width:760px)').matches){$('order').classList.remove('expanded');$('layerList').setAttribute('aria-expanded','false')}
}
function audition(){
 mode='b';summary();report();persist()
 if(loaded&&loaded.hash===JSON.stringify(payload())){
  clearTimeout(timer);pending=null;job++;sendMix();$('wav').disabled=$('ear').disabled=$('signal').disabled=$('spectrum').disabled=false
  $('runstate').className='';$('runstate').textContent=listeningTo()+ui(' · canlı',' · live')
 }else request(0)
}
const hasRepeatChance=()=>repeatIndex.slice(1).some(i=>mix[i]>0)||!!cfg.wordStutters?.some(r=>r.chance>0)||!!hereMarks()?.size
const stutterActive=()=>!mix[86]&&hasRepeatChance()
function layerActive(i){return !muted.has(i)&&(i!==7||stutterActive())}
function repeatDefaults(){
 if(hasRepeatChance()||cfg.wordStutters?.length)return {}
 const idx=mix[84]===100?mix[85]?0:3:1
 const defaults=groups[7][3][idx][1]
 return Object.fromEntries(repeatIndex.slice(1).map(i=>['p'+i,defaults['p'+i]??0]))
}
function enableStutter(){
 for(const [key,v] of Object.entries(repeatDefaults()))set(key,v)
 mix[86]=0;muted.delete(7)
}
function toggleLayer(i){
 if(i===7&&!layerActive(7)){
  enableStutter();modify(true);return
 }
 if(muted.has(i))muted.delete(i);else muted.add(i)
 if(i===7&&tab===7)panel()
 audition()
}
$('resBack').onclick=()=>chooseStage(5)
$('resToggle').onclick=()=>toggleLayer(6)
$('allOn').onclick=()=>{muted.clear();audition()}
$('stageBack').onclick=()=>chooseStage(tab===6?5:mainStages[mainStages.indexOf(tab)-1])
$('steps').onclick=()=>{
 let next=mainStages[mainStages.indexOf(parentStage(tab))+1]
 if(next!=null)chooseStage(next);else $('save').click()
}
// Each language keeps its own character. A language change starts a draft
// from the visible settings, never an overwrite of the source profile.
let speechKey='en',voices=MeltLayers.voices,english=[],otherDraft=null,draftName='',pitchBefore04=null
const speechOptions=()=>MeltSpeech.fields(speechKey)
const isTR=()=>speechKey.startsWith('tr')
function displayModel(key){
 if(key!==speechKey){closeDemo();stopVowels()}
 const before=speechKey,prev=$('voice').value
 speechKey=key;voices=MeltSpeech.voicesFor(key)
 if(key==='glados'&&!$('speechModel').querySelector('[value=glados]'))$('speechModel').add(new Option('EN · GLaDOS VITS','glados'))
 $('speechModel').disabled=$('speechModel').options.length===1
 $('speechModel').value=key
 $('voice').replaceChildren(...voices.map(v=>new Option(v,v)))
 if(voices.includes(prev))$('voice').value=prev
 $('editText').hidden=false;$('offer').hidden=isTR()||!offer;$('fresh').hidden=true
 $('pieces').setAttribute('aria-label',ui('Pasajlar','Passages'))
 if(reading&&passages.length&&(before.startsWith('tr')!==key.startsWith('tr'))){
  reading.options={lex:parseLex(localStorage[lexKey()]||''),quote:localStorage[quoteKey()]||(isTR()?'pause':'literal'),numbers:localStorage.meltNumbers14||'auto'}
 }
 if(!passages.length||(before.startsWith('tr')!==key.startsWith('tr'))){
  pause();discardNext();selection=drag=null;loaded=null;pos=left=0;zoom=1;follow=true;events=[];waitEnd=false
  passages=readScript()
  priorParts.clear();part=0
  fillPassages()
 }
 if(before!==key)Readings.refresh().catch(()=>{})
}
function fillPassages(){
 const picker=$('pieces')
 picker.replaceChildren()
 let group=picker,previous
 for(const [i,{text,section}] of passages.entries()){
  if(section!==previous){
   previous=section
   if(section){group=document.createElement('optgroup');group.label=section;picker.append(group)}
   else group=picker
  }
  const option=new Option(String(i+1).padStart(3,'0')+'  '+text,i)
  option.title=text;group.append(option)
 }
 refreshChapter()
 $('editText').textContent=ui('Metni düzenle','Edit text')
 $('editText').title=ui('Metni ve okunuşu düzenle','Edit script and pronunciation')
 $('pieces').value=String(part)
 $('prev').disabled=!part;$('next').disabled=part===passages.length-1
 if(!loaded){$('phrase').textContent=passages[part]?.text||'';$('time').textContent='…';$('report').textContent=''}
}
function captureDraft(){
 return {...snapshot(),part,current,two,draftName,publishedId,chosen:{...chosen},pitchBefore04}
}
function showDraft(s){
 mode='b';reference=null;rehydrate=null
 apply(s)
 switchPart(limit(s.part||0,0,passages.length-1))
}
$('speechModel').onchange=()=>{
 let target=$('speechModel').value
 if(target===speechKey)return
 if(target==='glados'&&!isTR()){
  const id=Object.keys(installed()).find(k=>installed()[k].engine==='glados')
  if(id){otherDraft=captureDraft();showDraft(installedDraft(id));return}
 }
 if(speechKey==='glados'&&target==='en'&&otherDraft&&MeltSpeech.mode(otherDraft)==='en'){
  const back=otherDraft;otherDraft=null;showDraft(back);return
 }
 if(target.startsWith('tr')===isTR()){
  displayModel(target);list();modify(true);return
 }
 const prior=captureDraft()
 let incoming=otherDraft
 if(!incoming||MeltSpeech.mode(incoming).startsWith('tr')!==target.startsWith('tr')){
  const name=(current||draftName).replace(/ · (EN|TR)$/,'')
  incoming={...snapshot(),current:'',draftName:name?name+(!target.startsWith('tr')?' · EN':' · TR'):'',part:0}
  incoming.synthesis={...incoming.synthesis,trDecoder:0,trRhythm:0,trShift:!target.startsWith('tr')?0:9}
  if(!target.startsWith('tr')&&incoming.voice==='Nisan')incoming.voice='Kore'
 }
 otherDraft=prior
 tab=4;page=0
 showDraft({...incoming,...MeltSpeech.fields(target)})
}
const makeCombinations=()=>[
 ['05',0,9,0,ui('Kikiri +9','Kikiri +9')],
 ['01',1,9,0,ui('Kokoro +9','Kokoro +9')],
 ['B',0,0,0,ui('Önceki','Original')],
 ['02',2,9,0,ui('Karma','Hybrid')],
 ['03',1,0,100,ui('Nisan ritmi','Nisan rhythm')],
 ['04',1,0,55,ui('İki ritim','Two rhythms')]
]
const combinations=makeCombinations()
function chooseCombination([code,trDecoder,trShift,trRhythm]){
 if(code==='04'){
  if(!pitchBefore04)pitchBefore04={center:cfg.center,follow:cfg.follow}
  Object.assign(cfg,{center:175,follow:42})
 }else if(pitchBefore04){
  if(cfg.center===175&&cfg.follow===42)Object.assign(cfg,pitchBefore04)
  pitchBefore04=null
 }
 if($('voice').value==='Nisan'&&code!=='03')$('voice').value='Kore'
 Object.assign(cfg,{trDecoder,trShift,trRhythm})
 muted.delete(4)
 modify(true)
}
function renderTurkish(){
 const box=$('trLab');box.replaceChildren();box.hidden=tab!==4||!isTR()
 if(box.hidden)return
 if(speechKey==='tr-kokoro'){
  box.append(node('small',ui('Deneysel Türkçe fonemler · Kokoro. B ve 01–05 için üstten TR · Kikiri seç.','Experimental Turkish phonemes with Kokoro. Select TR · Kikiri above for B and 01–05.')))
  return
 }
 const row=node('div','','routes28')
 for(const item of combinations){
  let b=button('',()=>chooseCombination(item))
  b.dataset.route=item[0]
  b.append(node('code',item[0]),node('span',item[4]))
  row.append(b)
 }
 const controls=node('div','','controls28')
 const sel=makeField(['trDecoder',ui('Ses üretimi','Decoder'),['Kikiri','Kokoro',ui('Kikiri → Kokoro','Kikiri → Kokoro')],0,ui('Kikiri Türkçe sesleri ve sürelerini planlar. Son sesi Kikiri, Kokoro veya yalnızca son dalga üreteci Kokoro olan karma yol üretir.','Kikiri plans the Turkish phones and timing. Choose its decoder, Kokoro’s decoder or just Kokoro’s waveform generator.')])
 const pitch=makeField(['trShift',ui('Perde farkı','Pitch offset'),-12,12,0,' st',ui('Perde katmanından önce uygulanır. 05 ve 01, B’yi dokuz yarım ses inceltir. Otomatik merkez sıfırken sabit perde baskındır.','Shift before pitch shaping, in semitones. 05 and 01 transpose B up nine semitones. A fixed centre can override this.')])
 const rhythm=makeField(['trRhythm',ui('Nisan ritmi','Nisan rhythm'),0,100,0,'%',ui('Seçili ritme Nisan’ın zamanlamasını ve vurgusunu karıştırır. Tını paylarını değiştirmez.','Blend Nisan timing and stress into the selected rhythm. Timbre shares stay unchanged.')])
 controls.append(sel,pitch,rhythm)
 let note=node('small','','trNote');note.id='trNote'
 box.append(row,controls,note)
}
function trSummary(){
 if(!$('trNote'))return
 const isNisan=$('voice').value==='Nisan'
 let r=isNisan?100:cfg.trRhythm
 for(let b of $('trLab').querySelectorAll('[data-route]')){
  let [id,d,t,n]=combinations.find(a=>a[0]===b.dataset.route)
  b.setAttribute('aria-pressed',cfg.trDecoder===d&&cfg.trShift===t&&n===r&&(id!=='04'||(cfg.follow===42&&cfg.center===175)))
 }
 $('ftrRhythm').closest('.field').querySelectorAll('input,button.default').forEach(x=>x.disabled=isNisan)
 for(const x of $('ftrRhythm').closest('.field').querySelectorAll('input'))if(document.activeElement!==x)x.value=r
 let mix=r===100?'Nisan':!r?$('voice').value:$('voice').value+' '+(100-r)+'% + Nisan '+r+'%'
 $('trNote').textContent=ui('Ritim · ','Rhythm · ')+mix+'　·　'+(pitchBefore04&&cfg.center===175&&cfg.follow===42?ui('04 · merkez 175 Hz, takip %42. ','04 · 175 Hz centre, 42% follow. '):'')+ui('Nisan, Kikiri’nin Türkçe sesi. Diğer 14 ses Kokoro’dan.','Nisan is the Turkish voice from Kikiri. The other 14 are from Kokoro.')
}


function list(resetReference=false){
 let db=JSON.parse(localStorage.land8||'{}'),names=Object.keys(db)
 const profilePicker=$('profiles')
 const option=(name,value,dirty)=>{
  const o=new Option(name+(dirty?ui(' · taslak',' · draft'):''),value)
  o.dataset.label=name
  return o
 }
 const blank=!current&&!publishedId&&draftName?draftName:reading?.profile?.name||ui('Yeni tasarım','New design')
 const scratch=reading?.id?pendingProfile('voice',reading.voice,reading.profile):pendingProfile('new','blank',{})
 profilePicker.replaceChildren(option(blank,'',!!scratch?.two))
 for(const n of names){
  const title=n+(db[n].language==='tr'&&!n.endsWith(' · TR')?' · TR':'')
  profilePicker.add(option(title,n,pendingProfile('profile',n,db[n]).two))
 }
 const api=document.createElement('optgroup')
 api.label=ui('Yerel sesler','Local voices')
 for(const [id,p] of Object.entries(installed())){
  if(p.language==='tr'&&!MeltSpeech.library.tr.length)continue
  const o=option(p.name,id,pendingProfile('api',id,p).two)
  o.dataset.voice=id;api.append(o)
  if(id===publishedId)o.selected=true
  o.title=id
 }
 if(api.children.length)profilePicker.append(api)
 if(!publishedId)profilePicker.value=current
 $('renameProfile').disabled=!current
 names=names.filter(n=>(db[n].language||'en')===speechOptions().language)
 const picker=$('reference'),finish=configureComparison(resetReference)
 for(const name of names)if(name!==current)picker.add(new Option(name,name))
 for(const [id,p] of Object.entries(installed())){
  if((p.language||'en')!==speechOptions().language)continue
  if(id===publishedId)continue
  const o=new Option(p.name+(names.includes(p.name)?' · '+id:''),id)
  o.dataset.voice=id;picker.add(o)
 }
 finish()
}
const layerMixKeys=new Set(order.flatMap(i=>keyset(i).filter(k=>codec.test(k)).map(k=>+k.slice(1))))
function changedLayers(){
 let saved=savedDesign()
 saved=saved||{}
 let diff=new Set()
 for(let i of order){
  if(muted.has(i)!==(saved.muted||[]).includes(i)||!same(layerValues(i),layerValues(i,saved)))diff.add(i)
 }
 if(speechKey!==MeltSpeech.mode(saved))diff.add(4)
 // Advanced mixer controls and the new-take seed live outside the layer sliders.
 const prior=unpack(saved)
 if(prior.cfg.seed!==cfg.seed)diff.add(7)
 for(let i=0;i<mix.length;i++)if(mix[i]!==prior.mix[i]&&!layerMixKeys.has(i))diff.add(8)
 two=diff.size>0
 return diff
}
function showNav(){
 let nav=$('order'),diff=changedLayers()
 if(!nav.children.length)for(let [n,i] of mainStages.entries()){
  let title=groups[i][0],row=node('div','','layer'),b=button(title,()=>chooseStage(i))
  let words=node('span','','trackLabel')
  words.append(node('strong',title),node('small',''))
  b.replaceChildren(node('code','0'+(n+1)),words,node('i',''));b.dataset.tab=i
  let toggle=button('',()=>toggleLayer(i),'bypass')
  toggle.append(node('span',''));toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',title+ui(" katmanını etkinleştir"," layer enabled"))
  row.style.setProperty('--tone',color(i));row.append(b,toggle);nav.append(row)
 }
 for(let [n,i] of mainStages.entries()){
  let r=nav.children[n],b=r.firstChild,t=r.lastChild,on=layerActive(i)
  b.classList.toggle('on',parentStage(tab)===i);b.lastChild.hidden=!(diff.has(i)||i===5&&diff.has(6));b.title=groups[i][0]+(!b.lastChild.hidden?ui(" · karakterde kaydedilmemiş değişiklik"," · unsaved changes"):'')
  t.setAttribute('aria-checked',String(on));r.classList.toggle('off',!on)
  b.setAttribute('aria-current',parentStage(tab)===i?'true':'false')
  t.title=groups[i][0]+' · '+(on?ui("Karakterde kapat","Disable in character"):ui("Karakterde aç","Enable in character"))
 }
 let idx=mainStages.indexOf(parentStage(tab)),next=mainStages[idx+1]
 $('clear').disabled=!diff.has(tab)
 if(tab===6){
  $('resToggle').textContent=muted.has(6)?ui("Rezonansı aç","Enable resonance"):ui("Rezonansı kapat","Disable resonance")
  $('resToggle').setAttribute('aria-pressed',String(!muted.has(6)))
  $('explain').textContent=muted.has(5)||!mix[11]?ui("Makine sesi kapalı. Karşılaştırmak için titreşimi aç ve makine payını yükselt.","Machine muted. Raise its mix to compare."):muted.has(6)?ui("Rezonans ayarları kapalı. Makine varsayılan zarfı kullanıyor.","Resonance is off. The machine uses its default envelope."):ui("Ana kanal aynı kalır. Bu iki ayar sadece makine sesindeki ünlüleri ve tiz ayrıntıları etkiler.","Both controls affect the machine channel. The main signal is unchanged.")
 }
 $('stageBack').style.visibility=idx?'visible':'hidden'
 $('stageBack').textContent=tab===6?ui("← Titreşim","← Vibration"):idx?'← '+groups[mainStages[idx-1]][0]:''
 $('steps').textContent=next!=null?groups[next][0]+' →':current&&!two?ui("Kaydedildi","Saved"):ui("Karakteri kaydet","Save character")
 $('steps').disabled=next==null&&!!current&&!two
 $('allOn').hidden=!muted.size
 $('previewNote').textContent=muted.size?[...muted].map(i=>groups[i][0]).join(', ')+ui(' kapalı',' off'):''
 $('previewNote').title=[...muted].map(i=>groups[i][0]).join(', ')
}
$('signalClose').onclick=()=>$('signalDialog').close()
$('signal').onclick=()=>{
 const a=mode==='a',src=a?reference:null
 const d=payload().design,p=settings(),bank=a?new Set(src?.muted):muted
 const lead=payload().opts[3],names=mixLabel(d.weights||MeltLayers.solo(lead))
 const info=[
  ['%'+d.span,ui("Merkez ","Centre ")+d.center+ui(" Hz · otomatik %"," Hz \u00b7 auto %")+d.follow,d.span/1.55],
  [d.inertia+' ms',ui("Taşıma %","Carry %")+d.carry+ui(" · nota "," \u00b7 note ")+d.stairs+' ct',d.carry],
  null,
  ['%'+d.detail,ui('Hız %','Speed %')+d.rate+' · '+ui("Seviye %","Level %")+d.n+ui(" · ünlü %"," · vowel %")+d.vowel,d.detail],
  [voices[lead]+ui(" ritmi"," rhythm"),names,100],
  ['%'+p[11],d.autoOsc?d.oscLow+'–'+d.oscHigh+ui(" Hz · takip"," Hz \u00b7 tracking"):d.root+ui(" Hz · çekim %"," Hz · pull %")+d.pull,p[11]],
  ['%'+d.env,ui("Model ayrıntısı %","Model detail %")+d.bypass,d.env],
  [events.length+ui(" olay"," events"),events.map(e=>e.label).join(' · ')||ui("Tekrar yok","No repeats"),Math.max(...[0,1,74,75,76,83].map(i=>p[i]))],
  ['%'+p[18]+ui(" oda"," room"),ui("Eko %","Echo %")+p[19]+' · '+p[20]+' ms',Math.max(p[18],p[19])]
 ]
 $('signalTitle').textContent=ui("Sinyal yolu · ","Signal path · ")+listeningTo()
 $('routes').replaceChildren(...order.map(i=>{
  let [v,details,amount]=info[i],off=bank.has(i)
  let row=button('',()=>{$('signalDialog').close();chooseStage(i)},'route')
  row.style.setProperty('--tone',color(i))
  let top=node('div','','space'),meter=node('div','','meter'),fill=node('div','')
  fill.style.width=(off?0:amount)+'%';meter.append(fill)
  top.append(node('b',groups[i][0]),node('code',off?ui("Kapalı","Off"):v))
  row.append(top,node('small',details),meter)
  return row
 }))
 $('signalDialog').showModal()
}
function summary(){
 showNav();syncLayer();trSummary()
 $('legacy').hidden=!cfg.mode
 let weights=cfg.weights,label=mixLabel(weights)
 const rhythm=$('voice').value,tones=voices.filter((_,i)=>weights[i])
 const effects=[[18,ui('oda','room')],[19,ui('eko','echo')],[15,ui('koro','chorus')],[12,ui('tiz','tone')],[16,ui('metal','metal')],[13,ui('doyum','drive')]]
  .filter(([i])=>mix[i]).map(([i,label])=>mix[i]+'% '+label)
 const stats=[
  [ui("Pasaj","Passage"),ui("Cümle","Sentence"),ui("Grup","Group"),ui("Kelime","Word"),ui("Hece","Syllable"),ui("Basamak","Step")][cfg.scope]+' · '+(cfg.scope===5?(cfg.stepChance?cfg.jump+'…'+cfg.jumpMax+' st':ui('şans %0','chance 0%')):ui('tonlama %','inflection %')+cfg.span),
  (cfg.stairs?cfg.stairs+' ct':cfg.hyst?ui('Tut ','Hold ')+cfg.hyst+' ct':ui('Sürekli','Continuous'))+' · '+cfg.inertia+' ms',
  null,
  cfg.rate+ui('% hız','% speed'),
  rhythm+(tones.length>1?' · '+tones.length+ui(' tını',' tones'):tones[0]!==rhythm?' → '+tones[0]:''),
  !mix[11]?ui("Pay sıfır","Zero mix"):('%'+mix[11]+' · '+(cfg.autoOsc?ui("Takip","Follow"):cfg.root+' Hz')),
  '',!stutterActive()?ui("Kapalı","Off"):mix[87]+'–'+mix[35]+ui(" tur · "," loops \u00b7 ")+(mix[4]+'').replace('.',',')+ui(" sn"," s"),
  effects.slice(0,2).join(' · ')||ui('Çıkış','Output')
 ]
 if(speechKey==='glados'){stats[4]='VITS';stats[3]=cfg.rate+'%';stats[0]=stats[1]=ui('Model yönetiyor','Model controlled')}
 for(const b of $('order').querySelectorAll('[data-tab]')){
  let i=+b.dataset.tab,el=b.querySelector('small')
  el.textContent=muted.has(i)?ui("Kapalı","Off"):en?stats[i].replace(/%([0-9.]+)/g,'$1%').replace(',','.'):stats[i]
  el.title=i===8?effects.join(' · '):i===4?rhythm+ui(' ritmi · ',' rhythm · ')+label:i===3?stats[i]+ui(' · Ünlü ',' · Vowel ')+cfg.vowel+'–'+cfg.vowelMax+'%':stats[i]
 }
 $('a').setAttribute('aria-pressed',String(mode==='a'))
 $('b').setAttribute('aria-pressed',String(mode==='b'))
 $('refGroup').classList.toggle('active',mode==='a')
 $('a').classList.toggle('on',mode==='a');$('b').classList.toggle('on',mode==='b')
 $('clear').hidden=!savedDesign();$('reset').disabled=$('clear').hidden||!two

 $('clear').title=groups[tab][0]+ui(" ayarlarını "," settings from ")+(current||draftName)+ui(" kaydından getir"," profile")
 $('copy').hidden=!current&&!publishedId
 $('editor').classList.toggle('preview',mode!=='b')
 $('monitor').classList.toggle('bypassed',muted.has(tab)||mode==='a')
 $('domain').title=ui('Sürgüler tasarımını değiştirir.','Sliders edit your version.')
 $('loop').hidden=!selection;$('speed').value=String(speed)
 const busy=publishedId&&savingVoices.has(publishedId)
 $('save').textContent=busy?ui('Kaydediliyor…','Saving…'):(current||publishedId)&&!two?ui("Kaydedildi","Saved"):ui("Kaydet","Save")+(two?' •':'')
 $('save').disabled=!!busy||!!(current||publishedId)&&!two
 updateWorkspace()
 $('save').title=publishedId?publishedId+ui(' · Stüdyo, CLI ve ajanlar için kaydet · Ctrl+S',' · Save for Studio, CLI and agents · Ctrl+S'):current?'“'+current+ui("” üzerine kaydet · Ctrl+S","” · overwrite · Ctrl+S"):ui("Yeni profil kaydet · Ctrl+S","Save new profile · Ctrl+S")
 $('blendInfo').textContent=ui('Tını · ','Timbre · ')+label
 $('blendSummary').hidden=tab!==4||speechKey==='glados'
 $('voice').disabled=speechKey==='glados'
 $('mixStrip').replaceChildren(...weights.map((p,i)=>{
  let b=node('i','');b.style.cssText='width:'+p/100+'%;background:'+swatches[i]
  return b
 }))
 $('machineMix').hidden=tab===5
 $('machineMix').classList.toggle('inactive',muted.has(5)||mode==='a')
 $('machineMix').title=muted.has(5)?ui("Titreşim kapalı. Ayar kaydedilir, duyulmaz.","Vibration is muted. Settings are retained."):''
 let ctrl=$('qp11')
 if(ctrl)ctrl.value=mix[11]
 refreshOsc();rarityNote();detailStatus()
 for(let input of document.querySelectorAll('input[type=range]:not(#pan)'))paintRange(input)
 for(let el of document.querySelectorAll('.field[data-key]')){
  let key=el.dataset.key
  const n=el.querySelector('.value input')
  if(n&&document.activeElement!==n)n.value=get(key)
  el.classList.toggle('idle',key==='center'&&cfg.follow===100||key==='root'&&!cfg.pull||key==='p20'&&!mix[19]||key==='hyst'&&!cfg.stairs&&cfg.hyst===0)
 }
 $('signal').disabled=$('spectrum').disabled=!loaded||loaded.hash!==JSON.stringify(payload())
 $('oscKey').title=ui('Noktalı çizgi sabit tonu, alttaki turkuaz şerit perdesiz sentezi gösterir.','Dots show steady pitch. The turquoise strip below shows unpitched synthesis.')
 $('oscKey').disabled=!settings()[11]
 $('oscKey').textContent=settings()[11]?ui("Osilatör","Oscillator"):ui("Osilatör kapalı","Oscillator off")

}
function context(text){
 $('context').textContent=text||''
}
// Paired bounds share the same values in both layouts. The boxes can
// always be edited independently, including when the two handles overlap.
const ranges={
 oscEarly:['oscLate',ui("Takip zamanı","Tracking offset"),-250,250,'ms',ui("Eksi değer notayı önce, artı değer sonra getirir. İki uç eşitse gecikme sabit kalır. Yalnızca ton kayar.","Negative values bring notes forward. Positive values delay them.")],
 oscMin:['oscMax',ui("Ek basamak","Extra step"),-12,12,'st',ui("Her yerel tona bu aralıktan bir adım eklenebilir. −12 bir oktav aşağı, +12 bir oktav yukarı. 0 ve 0 kapatır.","Choose an additional pitch step in this range per note.")],
 oscLow:['oscHigh',ui("Makine aralığı","Machine range"),1,520,'Hz',ui("Osilatörün en kalın ve en ince tonu. İki uç eşitse sabitlenir. Aralık dışındaki sesler de işlenir.","Limits the oscillator pitch. All audio is processed, including sounds outside this range.")],
 jump:['jumpMax',ui("İniş / çıkış","Down / up"),-8,8,'st',ui("Eksi aşağı, artı yukarı. −8 ile −3 hep iner. −8 ile +8 iki yönde de oynar. Eşit uçlar sabit adım verir.","Negative steps go down and positive steps go up. Values are in semitones.")],
 p87:['p35',ui("Tekrar sayısı","Repeat count"),1,6,'×',ui("Her takılma için bu aralıktan bir tam sayı seçilir. 2 ile 4 arası iki, üç veya dört ek tur demektir.","Draw a whole number in this range for each event. 2–4 means two, three or four extra loops.")],
 p49:['p2',ui("Kesit süresi","Slice duration"),20,200,'ms',ui("Ne kadar ses kopyalansın? Küçük değer kısa bir takılma verir. Seçilen ses kısa ise kesit de kısalır.","How much audio to copy. Shorter slices produce a tighter loop.")],
 p50:['p3',ui("Turlar arası","Loop gap"),0,130,'ms',ui("Tur sonundaki sessizlik. 0 ile 0 aralıksızdır. Büyük değerler tekrarları birbirinden ayırır.","Silence between loops. Set both values to zero for a continuous repeat.")],
 p51:['p9',ui("İlk turun sesi","First loop level"),0,100,'%',ui("İlk tekrarın seviyesi seçilir. %100 normal ses kadar, %50 yarı genliktir. Diğer turlar aşağıdaki oranda kısılır.","First-loop gain. 100% matches the source. Later loops follow the decay setting.")]
}
function addHint(el,help,mini){
 if(!help)return el
 let label=el.firstElementChild
 if(mini){label.title=help;return el}
 let hint=node('div','','explainField');hint.append(node('small',help));hint.hidden=true
 let b=button('?',()=>{if(hint.hidden)openDemo(hint,b,el.dataset.key);else closeDemo()},'tip')
 b.setAttribute('aria-label',label.textContent+ui(" hakkında"," help"));b.setAttribute('aria-expanded','false')
 if(candidateGroup(el.dataset.key))b.classList.add('sampleTip')
 else if(listeningExamples[el.dataset.key]||el.dataset.key?.startsWith('question'))b.classList.add('listenTip')
 label.append(b);el.append(hint)
 el.onpointerenter=el.onfocusin=()=>context(help)
 el.onpointerleave=el.onfocusout=()=>context()
 return el
}
function vowelRange(key){
 const [,label,min,max,,unit,help]=groups[3][4].find(row=>row[0]===key)
 return [key+'Max',label,min,max,unit.trim(),help]
}
function intervalField(key,mini){
 let [top,label,min,max,unit,help]=ranges[key]||vowelRange(key),pre=mini?'q':'f'
 if(key==='oscMin')help+=ui(' İki uç arasındaki kesirli değerler de seçilebilir.',' Draws can include fractional semitones.')
 let field=node('div','','field bounds'),track=node('div','','dualbar')
 field.dataset.key=key
 let pair=node('div','','pairnums'),inputs=[]
 field.append(node('span',label),track,pair)
 function sync(){
  let x=(get(key)-min)*100/(max-min),y=(get(top)-min)*100/(max-min)
  track.style.setProperty('--lo',x+'%');track.style.setProperty('--hi',y+'%')
  inputs[0].value=get(key);inputs[1].value=get(top)
 }
 function change(i,v){
  v=limit(Math.round(v),min,max)
  set(i?top:key,v)
  if(get(key)>get(top))set(i?key:top,v)
  sync();modify(false,key)
 }
 for(let i=0;i<2;i++){
  let k=i?top:key,o=node('input','')
  o.type='number';o.id=pre+k;o.min=min;o.max=max;o.step=1
  o.setAttribute('aria-label',label+(i?ui(" üst sınır"," upper limit"):ui(" alt sınır"," lower limit")))
  o.onfocus=()=>o.select()
  o.onchange=()=>{if(o.value===''||!Number.isFinite(+o.value))sync();else change(i,+o.value)}
  o.onkeydown=e=>{if(e.key==='Enter')o.blur();if(e.key==='Escape'){sync();o.blur()}}
  if(i)pair.append(node('span','–'))
  pair.append(o);inputs.push(o)
 }
 pair.append(node('small',unit))
 let thumb=null,move=e=>{
  let b=track.getBoundingClientRect(),v=min+(max-min)*limit((e.clientX-b.left)/b.width,0,1)
  if(thumb===null)thumb=v<(get(key)+get(top))/2?0:1
  if(get(key)===get(top))thumb=v<get(key)?0:1
  change(thumb,v)
 }
 track.onpointerdown=e=>{e.preventDefault();track.setPointerCapture(e.pointerId);thumb=null;move(e)}
 track.onpointermove=e=>{if(track.hasPointerCapture(e.pointerId))move(e)}
 track.onpointerup=()=>{thumb=null;if(!codec.test(key))request(0)}
 sync();return addHint(field,help,mini)
}
function stepPattern(mini,key='stepSeed'){
 let name=key==='stepSeed'?ui("Ton deseni","Pitch pattern"):ui("Takip deseni","Tracking pattern")
 let wrap=node('div','','seedrow'),reroll=button(ui("Yeni desen","New pattern"),()=>{cfg[key]=(cfg[key]+1)&2147483647;modify(true)})
 let n=node('input','');n.type='number';n.min=0;n.max=2147483647;n.id=(mini?'q':'f')+key;n.value=cfg[key];n.setAttribute('aria-label',name)
 n.onchange=()=>{if(n.value!==''&&n.checkValidity()){cfg[key]=+n.value;modify(true)}else n.value=cfg[key]}
 n.onkeydown=e=>{if(e.key==='Enter')n.blur()}
 wrap.append(node('span',name),n,reroll)
 wrap.title=ui("Önceki sayıyı yazınca aynı seçim geri gelir.","Re-enter the previous number to recover the same draws.")
 return wrap
}
function soundFilter(mini){
 let box=node('div','','soundfilter'),row=node('div','','vowels')
 let candidates=loaded?.m.map(m=>m[12]?.[2]?.[0])||[]
 for(let v of vowelNames){
  let off=!!(mix[90]&vowelBit(v))
  if(mini&&!candidates.includes(v)&&!off)continue
  let b=button('/'+v+'/',()=>{mix[90]^=vowelBit(v);modify(true)},off?'muted':'')
  b.title=(off?ui("Tekrar aç","Unmute vowel"):ui("Bu ünlüyü atla","Skip this vowel"))+' · '+(loaded?.m.filter(m=>m[12]?.[2]?.[0]===v).map(m=>m[0]).join(' · ')||ui("Bu pasajda aday yok","No candidates here"))
  b.setAttribute('aria-pressed',String(!off));row.append(b)
 }
 if(mix[90])row.append(button(ui("Hepsini aç","Enable all"),()=>{mix[90]=0;modify(true)}))
 box.append(node('small',mini?ui("Bu pasajın ünlüleri · tıklayarak kapat","Passage vowels · click to mute"):ui("Hangi ünlülerde dönsün? Üstü çizili sesler bütün pasajlarda atlanır. Örnekleri görmek için üzerine gel.","Crossed-out vowels are skipped in every passage. Hover for examples.")),row)
 return box
}
function sourceFields(mini,box){
 let add=k=>box.append(makeField(groups[7][4].find(r=>r[0]===k),mini))
 if(mix[84])add('p89')
 if(!mix[89]||mix[84]<100){add('p41');if(mix[41])add('p56')}
 if(mix[85]&&mix[84]){
  if(!mini)add('p88')
  box.append(soundFilter(mini))
 }
}
function refreshFilter(){
 let v=$('fields').querySelector('.soundfilter')
 if(v)v.replaceWith(soundFilter(false))
}

const swatches=['#bba9ff','#75cbb8','#f69bb4','#79adce','#f0c184','#adc586','#78cfed','#f5a873','#a1b1fa','#c7d890','#e59d9d','#e2afef','#82d6a8','#dbb17c','#86dec4']
const pct=x=>+(x/100).toFixed(2)+'%'
function mixLabel(w){return w.map((v,i)=>v?voices[i]+' '+pct(v):'').filter(Boolean).join(' · ')}
// Preserve relative shares, distributing the remaining hundredths once.
function divide(ids,reference,total){
 let result=voices.map(()=>0)
 if(!ids.length)return result
 let sum=ids.reduce((s,i)=>s+reference[i],0),rest=total
 let exact=i=>total*(sum?reference[i]/sum:1/ids.length)
 for(let i of ids)rest-=result[i]=Math.floor(exact(i))
 for(let i of [...ids].sort((a,b)=>(exact(b)-result[b])-(exact(a)-result[a])).slice(0,rest))result[i]++
 return result
}
function compose(){
 if(cfg.rhythmPrint&&!isTR())$('fields').append(makeField(['rhythmAmount',ui('Öğrenilen ritim','Learned rhythm'),0,100,100,'%',ui('0 ritim kaynağını, 100 öğrenilen 128 değeri kullanır.','0 uses the rhythm donor. 100 uses the fitted predictor vector.')]))
 if(cfg.voicePrint&&!isTR()){
  const line=node('div','','row')
  line.append(button(cfg.identityEnd==null?ui('Tını geçişi ekle','Add timbre fade'):ui('Tını geçişini kaldır','Remove timbre fade'),()=>{
   if(cfg.identityEnd==null)cfg.identityEnd=cfg.identity??100;else delete cfg.identityEnd;modify(true)
  }))
  $('fields').append(line)
  if(cfg.identityEnd!=null)$('fields').append(makeField(['identityEnd',ui('Bitiş tınısı','Ending timbre'),0,130,100,'%',ui('Pasaj boyunca iki sentez arasında geçer. İkinci üretim ek süre alır.','Crossfade two renders across each take. Costs one extra decoder pass.')]))
  $('fields').append(makeField(['identity',ui('Öğrenilen tını','Learned timbre'),0,130,100,'%',ui('0 karışımı, 100 kayıttan öğrenilen tınıyı kullanır. Ritim kaynağı bağımsızdır.','0 uses the mix. 100 uses the fitted recording style. Rhythm stays independent.')]))
  $('fields').append(node('small',ui('100% · yalnızca öğrenilen tını. Üzeri, karışımdan uzaklaşır.','100% uses the learned voice alone. Above 100% extrapolates away from the mix.'),'mixhint'))
 }
 let box=$('fields'),ids=cfg.weights.flatMap((v,i)=>v?[i]:[])
 let slot=node('div','','mixhead'),add=node('select','')
 add.id='addVoice';add.setAttribute('aria-label',ui("Tınıya ses ekle","Add a timbre source"))
 add.add(new Option(ui("＋ Ses ekle","＋ Add voice"),''));add.options[0].disabled=true
 for(let [i,name] of voices.entries())if(!ids.includes(i))add.add(new Option(name,i))
 add.disabled=ids.length===voices.length
 add.onchange=()=>{
  let id=+add.value,share=Math.round(10000/(ids.length+1))
  cfg.weights=divide(ids,cfg.weights,10000-share);cfg.weights[id]=share;modify(true)
 }
 let equal=button(ui("Eşit dağıt","Equal weights"),()=>{cfg.weights=divide(ids,voices.map(()=>1),10000);modify(true)})
 equal.disabled=ids.length<2
 slot.append(node('b',ui("Tını karışımı","Timbre mix")),add,equal);box.append(slot)
 const donor=$('voice').value
 if(!cfg.voicePrint&&voices.includes(donor)&&cfg.weights[voices.indexOf(donor)]!==10000){
  slot.append(button(ui('Yalnızca '+donor,'Use '+donor+' alone'),()=>{
   cfg.weights=voices.map(v=>v===donor?10000:0);modify(true)
  }))
 }
 for(let i of ids){
  let row=node('div','','donor'),tag=node('span',voices[i])
  row.style.setProperty('--swatch',swatches[i]);row.dataset.donor=i
  let s=node('input',''),n=node('input',''),remove=button('×',()=>{
   cfg.weights=divide(ids.filter(j=>j!==i),cfg.weights,10000);modify(true)
  })
  remove.title=voices[i]+ui(" sesini çıkar"," · remove voice");remove.setAttribute('aria-label',remove.title)
  s.type='range';n.type='number'
  for(let el of [s,n]){
   el.min=0;el.max=100;el.step=el===s?.1:.01;el.value=cfg.weights[i]/100
   el.setAttribute('aria-label',voices[i]+ui(" tını payı (%)"," timbre share (%)"));el.disabled=ids.length===1
  }
  remove.disabled=ids.length===1
  let ref
  function update(v,refresh){
   if(!Number.isFinite(v))return
   let exact=Math.round(limit(v,0,100)*100)
   cfg.weights=divide(ids.filter(j=>j!==i),ref||cfg.weights,10000-exact)
   cfg.weights[i]=exact
   for(let r of box.querySelectorAll('.donor'))for(let el of r.querySelectorAll('input'))el.value=cfg.weights[+r.dataset.donor]/100
   modify(refresh,'weights')
  }
  s.onpointerdown=()=>{ref=cfg.weights}
  s.oninput=()=>update(+s.value,false)
  s.onchange=()=>{ref=null;request(0)}
  n.onchange=()=>{if(n.value==='')n.value=cfg.weights[i]/100;else update(+n.value,false)}
  n.onkeydown=e=>{if(e.key==='Enter')n.blur()}
  row.append(tag,s,n,node('small','%'),remove);box.append(row)
 }
 let help=node('small',ui("Bir payı değiştirince diğerleri kendi oranlarını korur. Toplam her zaman %100.","Changing one weight redistributes the rest proportionally."),'mixhint')
 box.append(help)
}
function precisionField(){
 let wrap=node('div','','field'),s=node('input',''),n=node('input','')
 const encode=x=>x<=1?Math.round(x*100):100+Math.round(x-1)
 const decode=x=>x<=100?x/100:x-99
 s.id='fdetail';s.type='range';s.min=0;s.max=199;s.step=1;s.value=encode(cfg.detail)
 n.type='number';n.id='exactDetail';n.min=0;n.max=100;n.step=.01;n.value=cfg.detail
 for(let el of [s,n])el.setAttribute('aria-label',ui("Sesleri ayırt et (%)","Phonetic detail (%)"))
 function applyDetail(x){
  cfg.detail=Math.round(100*limit(x,0,100))/100
  s.value=encode(cfg.detail);n.value=cfg.detail
  s.setAttribute('aria-valuetext','%'+cfg.detail)
  modify(false,'detail')
 }
 s.setAttribute('aria-valuetext','%'+cfg.detail)
 s.oninput=()=>applyDetail(decode(+s.value));s.onchange=()=>request(0)
 n.onchange=()=>{if(n.value==='')n.value=cfg.detail;else applyDetail(+n.value)}
 n.onkeydown=e=>{if(e.key==='Enter')n.blur()}
 s.ondblclick=()=>applyDetail(100)
 let end=node('label','','precision');end.append(n,node('small','%'))
 wrap.append(node('span',ui("Sesleri ayırt et","Phonetic detail")),s,end)
 return wrap
}

const oscExpanded=new Set()
function oscillatorEditor(){
 const box=$('fields'),on=cfg.autoOsc===1
 let osc=node('div','','oscPanel');box.append(osc)
 let top=node('div','','oscTop')
 top.append(makeField(groups[5][4][0],true))
 top.querySelector('input').id='machineHere'
 let selector=node('div','','oscModes')
 for(let [v,label] of [[1,ui("Tonu izle","Follow pitch")],[0,ui("Tek merkez","Single centre")]]){
  let btn=button(label,()=>{cfg.autoOsc=v;modify(true)})
  btn.setAttribute('aria-pressed',String(cfg.autoOsc===v));selector.append(btn)
 }
 top.append(selector);osc.append(top)
 let status=node('div','','oscStatus'),read=node('div','','pitchPair')
 read.id='pitchPair'
 let state=node('span','');state.id='oscState';status.append(read,state)
 osc.append(status)
 let field=(target,k)=>{
  let spec=groups[5][4].find(r=>r[0]===k)
  let el=makeField(spec)

  target.append(el);return el
 }
 let preset=(label,obj)=>button(label,()=>{
  for(let [k,v] of Object.entries(obj))set(k,v)
  modify(true)
 })
 const palette=node('div','','palette')
 const clean={autoOsc:1,oscRatio:100,oscMin:0,oscMax:0,oscEarly:0,oscLate:0,oscHold:0,noise:0,jitter:0,breath:0,oscLow:65,oscHigh:333}
 for(const [title,sub,patch] of [
  [ui('Duru','Clear'),ui('23 harmonik · yumuşak takip','23 harmonics · soft tracking'),{p11:65,partials:23,tilt:-1,pull:65,oscHold:25}],
  [ui('Röle','Relay'),ui('32 harmonik · 50 ms kilit','32 harmonics · 50 ms latch'),{p11:76,partials:32,tilt:0,pull:92,oscHold:50,oscLow:105,oscHigh:315}],
  [ui('Yuvarlak','Round'),ui('8 harmonik · daha koyu','8 harmonics · darker tone'),{p11:70,partials:8,tilt:0,pull:85}]
 ]){
  const patchValues={...clean,...patch},b=preset(title,patchValues)
  b.append(node('small',sub));b.setAttribute('aria-pressed',Object.keys(patchValues).every(k=>get(k)===patchValues[k]))
  b.tonePreset=patchValues;palette.append(b)
 }
 const tips=node('small','','toneTips');tips.id='toneTips'
 osc.append(palette)
 let section=(id,label)=>{
  let block=node('details','','oscFold'),summary=node('summary','')
  let value=node('small','');value.id='osc_'+id
  summary.append(node('span',label),value)
  block.append(summary);block.open=oscExpanded.has(id)
  block.ontoggle=()=>{if(!block.open&&demo&&block.contains(demo.hint))closeDemo();if(block.isConnected){if(block.open)oscExpanded.add(id);else oscExpanded.delete(id)}}
  osc.append(block);return block
 }
 if(on){
  const tracking=section('tracking',ui('Perde takibi','Pitch tracking'))
  let ratio=node('div','','ratioLine'),quick=node('div','','ratioKeys')
  for(let v of [50,100,150,200]){
   let btn=preset(['½×','1×','1,5×','2×'][v/50-1],{oscRatio:v})
   btn.dataset.mult=v;quick.append(btn)
  }
  field(ratio,'oscRatio');ratio.append(quick);tracking.append(ratio)
  field(tracking,'oscLow')
  let limits=node('div','','oscInfo')
  limits.append(node('small',ui("Çarpan takip edilen tona uygulanır. Sınırlar en son devreye girer.","The ratio acts on tracked pitch. Limits apply last.")))
  let widen=button(ui("Aralığı genişlet","Widen range"),()=>{cfg.oscLow=1;cfg.oscHigh=520;modify(true)})
  widen.id='oscWide';limits.append(widen);tracking.append(limits)
  field(tracking,'pull')
  let clock=section('clock',ui("Zaman ve basamak","Timing and pitch steps"))
  let buttons=node('div','','oscButtons')
  for(let [label,obj] of groups[5][3])if(obj.autoOsc)buttons.append(preset(label===ui("Tonu izle","Follow pitch")?ui("Eşzamanlı","In sync"):label,obj))
  clock.append(buttons)
  field(clock,'oscEarly');field(clock,'oscMin');field(clock,'oscChance')
  clock.append(stepPattern(false,'oscSeed'))
  field(clock,'oscHold')
 }else{
  field(osc,'root');field(osc,'pull')
 }
 let timbre=section('tone',ui("Tını ve rezonans","Timbre and resonance"));osc.insertBefore(timbre,palette.nextSibling);timbre.append(tips)
 field(timbre,'partials');field(timbre,'tilt');field(timbre,'tailRatio')
 let r=node('div','','oscInfo')
 r.append(node('small',ui("Ünlü biçimi ve model ayrıntıları","Vowel shape and model detail")),button(ui("Rezonans ayarları ↗","Resonance settings ↗"),()=>chooseStage(6)))
 timbre.append(r)
 let air=section('air',ui("Hava ve gürültü","Air and noise"))
 air.append(preset(ui("Havayı ve gürültüyü kapat","Remove air and noise"),{noise:0,jitter:0,breath:0}))
 for(let k of ['breath','noise','jitter'])field(air,k)
}
function refreshOsc(){
 if(tab!==5||!$('oscState'))return
 let c=cfg,quiet=muted.has(5)||!mix[11]||mode==='a'
 let t=loaded?.tr,f=t?.osc
 let active=f?.filter(v=>v>0).length||0
 let clipped=active&&t?.oscLimited?100*t.oscLimited/active:0
 let status=$('oscState')
 for(const b of document.querySelectorAll('.palette button'))b.setAttribute('aria-pressed',Object.keys(b.tonePreset).every(k=>get(k)===b.tonePreset[k]))
 const center=f?.filter(v=>v>0).sort((a,b)=>a-b)[Math.floor(active/2)]
 const band=center&&!quiet?ui('Orta perdede son harmonik ≈ ','Top harmonic at median pitch ≈ ')+Math.min(10.5,center*c.partials/1000).toFixed(1)+' kHz. ':''
 const still=!c.oscEarly&&!c.oscLate&&!c.oscMin&&!c.oscMax
 $('toneTips').textContent=band+(c.partials<12?ui('Alçak notalar boğuksa harmonikleri artır. ','Raise harmonics for muffled low notes. '):'')+(c.autoOsc&&still?ui('Zaman ve ek basamak sıfır. Değişme şansı etkisiz.','Timing and pitch offsets are zero. Change probability has no effect.'):'')
 let dirty=loaded?.hash!==JSON.stringify(payload())
 status.textContent=mode==='a'?ui("Tasarımıma dön","Switch to My version"):muted.has(5)?ui("Titreşim kapalı · soldan aç","Vibration off · enable on the left"):!mix[11]?ui("Makine payını artırarak dinle","Raise machine mix to listen"):dirty?ui("Yeni perde hesaplanıyor…","Computing pitch…"):c.breath===100?ui("Fısıltıda düzenli titreşim yok","No periodic pitch in whisper mode"):!c.autoOsc?ui("Sabit merkez · ","Fixed centre · ")+c.root+' Hz':clipped?ui('Sınırda · %'+clipped.toFixed(1).replace('.',','),'At limit · '+clipped.toFixed(1)+'%'):ui("Perde belirlediğin aralıkta","Pitch in range")
 status.classList.toggle('clipped',!!clipped&&!quiet&&!dirty)
 let warn=$('oscWide')
 if(warn)warn.hidden=!clipped||quiet||dirty||c.oscLow===1&&c.oscHigh===520
 let mixCtl=$('machineHere')
 mixCtl.value=mix[11]
 for(let b of document.querySelectorAll('[data-mult]'))b.setAttribute('aria-pressed',String(+b.dataset.mult===cfg.oscRatio))
 let range=(a,b)=>a===b?a:a+' … '+b
 if($('osc_tracking'))$('osc_tracking').textContent=c.oscRatio+'% · '+range(c.oscLow,c.oscHigh)+' Hz'
 if($('osc_clock'))$('osc_clock').textContent=range(c.oscEarly,c.oscLate)+' ms · '+range(c.oscMin,c.oscMax)+' st · '+c.oscChance+'%'
 $('osc_tone').textContent=c.partials+ui(' harmonik',' harmonics')+' · '+c.tilt+ui(' dB/okt',' dB/oct')
 $('osc_air').textContent=c.breath||c.noise||c.jitter?ui("Fısıltı %","Whisper %")+c.breath+ui(" · gürültü %"," · noise %")+c.noise+ui(" · sapma %"," \u00b7 jitter %")+c.jitter:ui("Kapalı","Off")
 showPitch()
}
// Held excitation and aperiodic resynthesis are reported independently
// of the model's F0 trace. A noise band has no pitch to plot.
function releaseLabel(T,k){
 if(!settings()[11])return ''
 let segment=T?.release?.find(([a,b])=>a<=k&&k<b)
 if(!segment)return ''
 return segment[2]?ui('Sentez · sabit ton ','Synthesis · steady tone ')+Math.round(segment[2])+' Hz':ui('Sentez · perdesiz','Synthesis · unpitched')
}
function showPitch(){
 if(tab!==5||!$('pitchPair'))return
 let i=Math.floor(pos*80),f=loaded?.tr.f[i],osc=loaded?.tr.osc?.[i]
 let label=x=>x>0?Math.round(x)+' Hz':'—'
 let msg=ui("Ses ","Voice ")+label(f)+ui("   →   Makine ","   →   Machine ")+label(mode==='a'||muted.has(5)||!mix[11]||cfg.breath===100?0:osc)
 if(!f||f<=55)msg=releaseLabel(loaded?.tr,i)||ui("Perde · sesli bir noktada ölçülür","Pitch · measured in voiced regions")
 if($('pitchPair').textContent!==msg)$('pitchPair').textContent=msg
}

// The field objects, ranges and persistence still belong to MeltLayers.
function arrangeFields(){
 const area=$('fields')
 const columns={
  0:[[ui("Merkez","Centre"),'limitPitch','pitchCeiling','scope','follow','center','span'],[ui("Basamak ve bitiş","Steps and ending"),'stepChance','jump','stepSeed','landing','drift']],
  1:[[ui("Geçiş","Transition"),'carry','inertia','up','down'],[ui("Nota ve tepki","Note response"),'stairs','hyst','overshoot','release']],
  3:[[ui("Ses ayrımı","Definition"),'detail','memory','n'],[ui("Ünlüler","Vowels"),'vClass','vowel']],
  6:[[ui("Ünlü zarfı","Vowel envelope"),'env'],[ui("Tiz ayrıntılar","High frequencies"),'bypass']],
  7:[[ui("Tekrar","Repeat"),'p87','p49','p36'],[ui("Dağılım","Distribution"),'p4','p91']],
  8:[[ui("Renk ve doku","Colour and texture"),'p12','p13','p15','p16'],[ui("Mekân","Space"),'p18','p19','p20']]
 }[tab]
 if(!columns)return
 const rows=new Map([...area.children].map(r=>[r.dataset.key||r.querySelector('#fstepSeed')?.id,r]))
 const pair=node('div','','banks')
 for(let [name,...keys] of columns){
  let bank=node('div','','bank')
  bank.append(node('h3',name))
  for(let k of keys){
   let r=rows.get(k==='stepSeed'?'fstepSeed':k)
   if(r)bank.append(r)
  }
  if(bank.children.length>1)pair.append(bank)
 }
 area.prepend(pair)
 if(tab===3){
  const timing=node('div','','banks questions')
  for(const [title,...keys] of [[ui('Zamanlama','Timing'),'rate','wordTime','commaTime','sentenceTime'],[ui('Diziler ve paragraflar','Lists and paragraphs'),'numberTime','paragraphTime','naturalEnd','quietMs']]){
   const side=node('div','','bank')
   side.append(node('h3',title))
   for(const key of keys)if(rows.has(key))side.append(rows.get(key))
   timing.append(side)
  }
  area.append(timing,node('small',ui('Beklemeler model süresinin yüzdesi. 100–100 değişmez. 25 ms adımlarına yuvarlanır.','Breaks scale model time. 100–100 keeps it. Durations round to 25 ms steps.')))
  if(cfg.phoneClock&&Object.keys(cfg.phoneClock).length){
   const line=node('div','','row gestureRule')
   line.append(node('small',ui('Kayıtla eşleşen pasajlarda hizalama hız ve süre ayarlarını geçersiz kılar.','For matching passages the reference overrides speed and timing.')),
    button(ui('Hizalamayı kaldır','Remove alignment'),()=>{delete cfg.phoneClock;modify(true)}))
   area.append(line)
  }
  if(MeltLayers.legacyTiming.some(k=>cfg[k])){
   const line=node('div','','row gestureRule')
   line.append(node('small',ui('Bu kayıtta eski sabit süre ayarları var.','This profile includes previous fixed timing adjustments.')),
    button(ui('Model süresine dön','Use model timing'),()=>{for(const k of MeltLayers.legacyTiming)delete cfg[k];modify(true)}))
   area.append(line)
  }
 }
 if(tab===3){
  const box=node('div','','banks questions')
  for(const [title,...keys] of [[ui('Son ünlü','Final vowel'),'commaVowel','endVowel','listVowel'],[ui('Ara söz','Asides'),'asideVowel','asidePitch']]){
   const side=node('div','','bank')
   side.append(node('h3',title))
   for(const key of keys)if(rows.has(key))side.append(rows.get(key))
   if(side.children.length>1)box.append(side)
  }
  if(isTR())box.style.gridTemplateColumns='1fr'
  area.append(box)
  const line=node('div','','row gestureRule')
  const redraw=button(ui('Yeni yorum','New take'),()=>$('retake').click())
  redraw.title=ui('Yeni yorum tüm rastgele seçimleri yeniler.','New take redraws all random choices.')
  line.append(node('small',ui('0–0 üstteki ayarı devralır. Her ünlüye tek oran uygulanır.','0–0 inherits the parent rule. Each vowel uses one range.')),redraw)
  area.append(line)
 }
 if(tab===0){
  const edges=node('div','','banks questions')
  for(const [k,name] of [['ending',ui('Durağa girerken','Approach')],['reset',ui('Yeniden başlarken','Restart')]]){
   const side=node('div','','bank')
   side.append(node('h3',name),rows.get(k));edges.append(side)
  }
  area.append(edges)
  const bank=node('div','','banks questions')
  for(const [title,...keys] of [[ui('Sorular','Questions'),'questionScope','questionChance'],[ui('Hareket','Contour'),'questionShape','questionLift','questionMs']]){
   const side=node('div','','bank')
   side.append(node('h3',title))
   for(const key of keys)if(rows.has(key))side.append(rows.get(key))
   if(side.children.length>1)bank.append(side)
  }
  area.append(bank)
 }
}

function panel(){
 if(tab===2)tab=3
 closeDemo()
 const [name,title,desc,examples,rows]=groups[tab]
 let panelId=tab+'-'+(tab===7?page:0)
 if($('editor').dataset.section!==panelId){$('editor').dataset.section=panelId;$('editor').scrollTop=0}
 $('editor').style.setProperty('--tone',color(tab))
 $('heading').textContent=name;$('heading').title=title;$('domain').textContent=('0'+(mainStages.indexOf(parentStage(tab))+1)).slice(-2)+'　/　'+([ui("PERDE","PITCH"),ui("F0 DİNAMİĞİ","F0 DYNAMICS"),ui("ZAMANLAMA","TIMING"),ui("TEMSİL","REPRESENTATION"),ui("STİL","STYLE"),ui("KAYNAK","SOURCE"),ui("FİLTRE","FILTER"),ui("HECE TEKRARI","SYLLABLE REPEAT"),ui("MİKS","MIX")])[tab]
 $('explain').textContent=desc
 $('motionInfo').hidden=tab!==1
 if(!loaded)$('motionInfo').textContent=ui("Perde hesaplanıyor…","Computing pitch…")
 $('resHead').hidden=tab!==6
 $('explain').hidden=false
 renderRecipes(examples)
 if(tab===1){
  let flat=!muted.has(0)&&cfg.span===0&&cfg.drift===0
  if(flat&&(!cfg.follow||cfg.scope===0))$('explain').textContent=ui("Her parça tek notada. Perde’de Kelime veya Basamak seçip otomatik merkezi açarsan geçişler oluşur.","One note per segment. Choose Word or Step under Pitch and enable auto centre to create transitions.")
  else if(flat)$('explain').textContent=ui("Tonlama %0. Basamaklar kendi içinde düz kalır. Kelimeler arasındaki kaymayı duymak için Kayarak’ı dene. Notaya yuvarlamak için önce Perde’den doğal tonlama ekle.","Inflection is at 0%. Try Glide for transitions between words. Add natural inflection to hear note snapping.")
  else $('explain').textContent=ui("Gri çizgi hedef, turuncu çizgi uygulanacak perde. Önceki tonu taşı, en çok geçiş süresiyle birlikte çalışır. Hazır ayarlar bu katmandaki diğer değerleri de değiştirir.","Grey shows the target and orange shows applied pitch. Carry works with transition time. Presets can change other motion controls.")
 }
 if(tab===3&&(mix[23]||mix[6]||mix[34]||mix[7])){
  $('explain').textContent=ui("Stüdyodaki çıkış durakları da açık. Modelin zaman planını tek başına duymak için onları devreden çıkar.","Studio output pauses are active. Disable them to hear model timing on its own.")
  $('choices').append(button(ui("Çıkış duraklarını kapat","Disable output pauses"),()=>{for(let i of [23,6,34,7])mix[i]=0;modify(true)}))
 }
 let controls=rows.slice()
 $('loopPages').hidden=tab!==7

 if(tab===0&&cfg.scope===5)$('explain').textContent=ui("Vurgudan önce bir hece duyuluyorsa ton değişebilir. Şans nerede, aralık ne kadar değişeceğini belirler. Aynı desende aynı sonucu duyarsın.","Pitch can step at the main stress after a lead-in syllable. Probability controls where, range controls how far. The same pattern repeats the draws.")
 if(!$('qp11'))$('machineMix').append(makeField(groups[5][4][0],true))
 controls=controls.filter(r=>r[0]!=='p11')
 if(tab===0){
  let keys=['limitPitch','pitchCeiling','scope','span','stepChance','jump','landing','follow','center','drift','questionScope','questionShape','questionLift','questionChance','questionMs','ending','reset']
  controls=keys.map(k=>controls.find(r=>r[0]===k))
 }
 $('fields').replaceChildren()
 $('fields').dataset.tab=tab
 renderTurkish()
 if(speechKey==='glados'&&[0,1,3,4].includes(tab)){
  $('choices').replaceChildren()
  $('explain').textContent=ui('VITS kendi ritmini, perdesini ve tınısını üretir. Hız için Söyleyiş, efektler için Çıkış bölümünü kullan.','VITS generates its own pitch, rhythm and timbre. Set speed in Articulation and effects in Output.')
  if(tab===3)$('fields').append(makeField(rows.find(x=>x[0]==='rate')))
  else $('fields').append(node('p',ui('Bu bölüm Kokoro sesleri içindir.','These controls apply to Kokoro voices.')))
  layerFocus();summary();context();report();return
 }
 if(tab===4)compose()
 if(tab===7){controls=[];loopFields()}
 if(tab===5){controls=[];oscillatorEditor()}
 for(let [key,title,min,max,d,unit,help,step] of controls){
  if(['jump','jumpMax','stepChance','stepSeed'].includes(key)&&cfg.scope!==5)continue
  if(tab===3&&key.endsWith('Max'))continue
  if(isTR()&&key.startsWith('aside'))continue
  if(key.startsWith('question')&&key!=='questionScope'&&!cfg.questionScope)continue
  if(key==='pitchCeiling'&&!cfg.limitPitch)continue
  if(key==='jumpMax'||key==='stepSeed'||key==='oscHigh'||(key==='oscLow'&&!cfg.autoOsc)||(key==='root'&&cfg.autoOsc))continue
  $('fields').append(makeField([key,title,min,max,d,unit,help,step]))
  if(key==='jump')$('fields').append(stepPattern(false))
 }


 if(tab===3)$('fields').append(makeField(['wordTime',ui('Sözcük arası','Word spacing'),50,800,100,'%',ui('Noktalama olmayan sözcük aralıklarını modelin tahminine göre çarpar.','Scales model separator durations between unpunctuated words.')]))
 arrangeFields()
 if(tab===0){
  $('fields').append(makeField(['pitchEnd',ui('Pasaj sonunda perde farkı','Pitch ramp end'),-12,12,0,' st',ui('Sıfırdan başlar, sınıra gelmeden önce uygulanır.','Ramps from zero before pitch limiting.')]))
  if(cfg.span>=100)$('fields').append(node('small',cfg.span===100?ui('Doğal tonlama %100 iken merkez temel eğriyi değiştirmez.','At 100% inflection the centre has no effect on the raw contour.'):ui('Doğal tonlama %100 üstünde. Merkez yükselince hedef alçalabilir.','Above 100% inflection, raising the centre can lower the target.')))
 }
 if(tab===8){
  $('fields').append(makeField(['levelEnd',ui('Pasaj sonu seviye farkı','Level ramp end'),-24,6,0,' dB',ui('Pasaj boyunca iki kanala uygulanır.','Applied to both channels over each take.')]))
  if(!cfg.acoustics)$('fields').append(button(ui('Kayıt akustiği ekle','Add recording acoustics'),()=>{
   cfg.acoustics={dynamics:0,formant:100,early:0,reflectionMs:80,slap:0,slapMs:170,space:0,decayMs:700,eq:Array(7).fill(0),response:Array(25).fill(0)};modify(true)
  }))
 }
 if(tab===8&&cfg.acoustics){
  const details=node('details','')
  details.append(node('summary',ui('Kayıt akustiği','Recording acoustics')))
  const grid=node('div','','banks')
  for(const rows of [
   [['formant',ui('Formantlar','Formants'),85,115,'%'],['dynamics',ui('Dinamik aralık','Dynamics'),-40,70,'%'],['early',ui('İlk yansıma','First reflection'),0,60,'%'],['reflectionMs',ui('Gecikme','Delay'),18,400,'ms']],
   [['space',ui('Yankı','Reverb'),0,145,'%'],['decayMs',ui('Sönüm','Decay'),110,2600,'ms'],['slap',ui('Tekrar','Repeat'),0,55,'%'],['slapMs',ui('Tekrar süresi','Repeat delay'),45,550,'ms']]
  ]){
   const bank=node('div','','bank')
   for(const [k,label,lo,hi,u] of rows)bank.append(makeField(['fx.'+k,label,lo,hi,initial('fx.'+k),u,label]))
   grid.append(bank)
  }
  details.append(grid)
  for(const [key,size,low,high,label] of [['eq',7,-12,12,ui('Ekolayzır','Equalizer')],['response',25,-45,12,ui('Referans eğrisi','Reference curve')]]){
   const box=node('details'),body=node('div','','curve303')
   box.append(node('summary',label+' · dB'))
   for(let j=0;j<size;j++){
    const hz=Math.round(key==='eq'?100*2**j:50*2**(j/3))
    const row=node('label',hz+' Hz'),control=node('input')
    Object.assign(control,{type:'number',min:low,max:high,step:key==='eq'?1:.1,value:cfg.acoustics[key]?.[j]??0})
    control.setAttribute('aria-label',label+' '+hz+' Hz')
    control.onchange=()=>{
     if(!control.value||!control.checkValidity()){control.value=cfg.acoustics[key]?.[j]??0;return}
     let a=[...(cfg.acoustics[key]||Array(size).fill(0))];a[j]=+control.value
     cfg.acoustics={...cfg.acoustics,[key]:a};modify(false)
    }
    row.append(control);body.append(row)
   }
   box.append(body,button(ui('Düzleştir','Flatten'),()=>{cfg.acoustics={...cfg.acoustics,[key]:Array(size).fill(0)};modify(true)}));details.append(box)
  }
  details.append(button(ui('Kayıt akustiğini kaldır','Remove recording acoustics'),()=>{delete cfg.acoustics;modify(true)}))
  $('fields').append(details)
 }
 layerFocus();summary();context();report()
}
function makeField([key,title,min,max,d,unit,help,step],mini=false){
  if(key==='detail'){let el=precisionField();el.dataset.key=key;return addHint(el,help,mini)}
  if(ranges[key]||MeltLayers.articulationRanges.includes(key)||MeltLayers.timingRanges.includes(key)){let el=intervalField(key,mini);el.dataset.key=key;return el}
  let short={n:ui("Seviye hareketi","Level motion"),p91:ui("Nadirlik etkisi","Rarity influence")}
  let field=node('div','','field'),label=node('span',short[key]||title)
  field.dataset.key=key;field.append(label)
  if(Array.isArray(min)){
   let sel=node('select','');sel.id=(mini?'q':'f')+key;sel.setAttribute('aria-label',title)
   min.forEach(e=>sel.add(new Option(e)));sel.selectedIndex=get(key);sel.onchange=()=>{set(key,sel.selectedIndex);modify(true)}
   field.append(sel);help=d
  }else{
   let s=node('input','');s.type='range';s.min=min;s.max=max;s.step=step||1;s.value=get(key);s.id=(mini?'q':'f')+key;s.setAttribute('aria-label',title)
   let val=node('label','','value'),n=node('input','')
   n.type='number';n.min=min;n.max=max;n.step=step||1;n.value=get(key)
   n.setAttribute('aria-label',title+ui(" değeri"," value")+(unit?' ('+unit.trim()+')':''))
   if(step>1){
    const increment=ui('Adım · ','Increment · ')+step+unit
    n.title=s.title=increment
    help=(help?help+' ':'')+increment
   }
   n.onfocus=()=>n.select()
   n.onkeydown=e=>{if(e.key==='Enter')n.blur();if(e.key==='Escape'){n.value=get(key);n.blur()}}
   n.onchange=()=>{
    if(n.value!==''&&Number.isFinite(+n.value)){
     s.value=limit(+n.value,min,max)
     if(s.validity.stepMismatch)s.stepUp(0)
     s.oninput();s.onchange()
    }
    n.value=get(key)
   }
   let reset=button('↺',()=>{s.value=initial(key);s.oninput();s.onchange()},'default')
   reset.title=ui("Varsayılan · ","Default · ")+initial(key)+unit
   reset.setAttribute('aria-label',title+ui(" varsayılanına dön"," · reset to default"))
   val.append(n,node('small',unit))
   s.oninput=()=>{set(key,+s.value);n.value=get(key);modify(false,key);context(help)}
   s.onchange=()=>{
    if(key==='p84')panel()
    if(!codec.test(key))request(0)
   }
   s.ondblclick=()=>reset.click();field.append(s,val,reset)
  }
  if(key==='vClass')help=[
   ui("Her sentez parçasında tek bir ünlü seçilir. Birleşik pasajda birkaç kez duyabilirsin.","One vowel per synthesis segment. A combined passage may contain several."),
   ui("Telaffuzdaki ana (ˈ) ve yan (ˌ) vurguları izler. İşaretten hemen sonraki ünlü değişir. Vurgu işareti yoksa kelimeyi atlar.","Follow primary (ˈ) and secondary (ˌ) stress. Words without stress marks are skipped."),
   ui("Her kelimede duyulan ilk ünlüyü değiştirir. Tek ünlülü kelimede son ünlüyle aynıdır.","Change the first pronounced vowel of each word. In a one-vowel word it is also the last."),
   ui("Her kelimede duyulan son ünlüyü değiştirir. Sözcüğün sonundaki sessiz harfleri uzatmaz.","Change the last pronounced vowel in each word. Silent letters stay silent."),
   ui("Vurgulu ve vurgusuz tüm ünlüler değişir. Ünsüzler kendi sürelerini korur.","Change all stressed and unstressed vowels. Consonant durations stay intact.")
  ][cfg.vClass]
  return addHint(field,help||'',mini)
}
function cueRegion(result,word){
 const parts=word.split(' '),index=result.m.findIndex(m=>m[0].toLowerCase().replace(/[^a-z-]/g,'')===parts[0])
 if(index<0)return {}
 let start=Math.max(0,result.m[index][1]/1000-.28),stop=Math.min(result.x.duration,(result.m[index+parts.length-1]||result.m[index])[2]/1000+.25)
 let width=Math.max(stop-start+.42,1.55)
 return {selection:[start,stop],pos:start,left:Math.max(0,start-.2),zoom:Math.max(1,result.x.duration/width),follow:false}
}
function listenHere(t){
 if(!loaded)return
 let a=Math.max(0,t-.42),b=Math.min(loaded.x.duration,t+.72)
 selection=[a,b];zoom=Math.max(1,loaded.x.duration/1.6);left=Math.max(0,a-.18)
 syncFlow();seek(a);follow=false;play()
}
// Compare the same timing slots that drive the overlay and the audition.
function timingEdits(rows){
 const match=/[.,:;!?aeiouɑæɐəɚɛɜɪɔʊʌɒAIQOWYᵊ]/
 const candidates=rows.filter(e=>match.test(e.c))
 const inside=candidates.filter(e=>!selection||e.at<selection[1]&&e.at+e.len>selection[0])
 return (inside.length?inside:candidates).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
}
function timingLabel(e){
 const word=loaded.m.find(w=>w[1]<=e.at*1000-75 && w[2]>e.at*1000-75)
 return /[.,:;!?]/.test(e.c)?({',':ui("Virgül","Comma"),'.':ui("Nokta","Full stop"),'!':ui("Ünlem","Exclamation"),'?':ui("Soru","Question"),':':ui("İki nokta","Colon"),';':ui("Noktalı virgül","Semicolon")})[e.c]:(word?word[0]+' ':'')+'/'+symbol(e.c)+'/'
}
function detailStatus(){
 let active=tab===7&&layerActive(7)
 let edges=$('edges'),hits=$('hits')
 edges.replaceChildren();hits.replaceChildren()
 $('loopPages').querySelector('.patternRow')?.remove()
 if(!loaded||mode==='a')return
 let T=loaded.tr
 refreshFilter()
 let steps=(T.steps||[]).map(([l,r,a,h,interval])=>{
  let w=loaded.m.find(m=>Math.abs(m[1]-(a*12.5-75))<14)
  return [r/80,w?.[0]||clock(r/80),Math.round(T.f[l]),Math.round(T.f[r]),interval]
 })
 let close=t=>!!selection&&t>=selection[0]&&t<=selection[1]
 if(selection)steps.sort((a,b)=>+close(b[0])-+close(a[0]))
 let held=T.landings?.find(([l,r])=>!selection||selection[0]<r/80&&selection[1]>l/80)
 if(tab===0||tab===1){
 if(tab===0)for(let [a,b] of (T.questions||[]).slice(0,4)){
  let hz=T.f.slice(a,b).filter(x=>x>55).map(Math.round)
  if(!hz.length)continue
  let word=loaded.m.find(w=>w[1]<=a*12.5&&w[2]>=a*12.5-75&&w[0].endsWith('?'))
  let q=button('▶ '+(word?.[0]||'?'),()=>listenHere(a/80))
  let peak=Math.max(...hz),end=hz.at(-1)
  q.append(node('span',(peak>end?[hz[0],peak,end]:[hz[0],end]).join(' → ')+' Hz'))
  q.title=ui("Sentezin soru tonlamasını dinle","Listen to the synthesized question ending")
  edges.append(q)
 }
 if(held){
  let [a,b,ref,before,after]=held
  let name=loaded.m.find(w=>Math.abs(w[1]-(a*12.5-75))<14)?.[0]||ui("Bitiş","Ending")
  let q=button('▶ '+name+' · '+Math.round(ref)+' Hz',()=>{
   selection=[Math.max(0,a/80-.22),Math.min(loaded.x.duration,b/80+.08)]
   syncFlow();seek(selection[0]);play()
  })
  q.title=ui("Son kelimenin perde aralığı · ","Last-word pitch range · ")+before+' → '+after+ui(" yarım ses"," semitones")
  edges.append(q)
  steps=steps.filter(([at])=>at<a/80||at>=b/80)
 }
 if(T.steps?.length){
  edges.append(node('small','Hz'))
  for(let [t,name,a,b,interval] of steps.slice(0,3)){
   let q=button('▶ '+name,()=>listenHere(t));q.append(node('span',a+' → '+b));q.title=ui("İstenen adım ","Requested step ")+interval+ui(" yarım ses · modelin uyguladığı perde "," semitones · applied ")+a+' → '+b+' Hz';edges.append(q)
  }
 }else if(cfg.scope===5&&!muted.has(0))edges.append(node('small',ui("Bu pasajda ","This passage has ")+(T.eligible||0)+ui(" uygun kelime, 0 basamak."," eligible words, 0 steps.")))
 }
 if(tab===3&&!muted.has(3))for(const [a,b,name,shift] of (T.asides||[]).slice(0,4)){
  const play=button('▶ '+name,()=>listenHere(a/80))
  if(shift)play.append(node('span',(shift>0?'+':'')+shift+' st'))
  play.title=ui('Ara sözü dinle','Listen to the aside')
  edges.append(play)
 }
 if(tab===3&&!muted.has(3)){
  const inScope=a=>!selection||a/80>=selection[0]&&a/80<=selection[1]
  const gaps=(T.gaps||[]).filter(([a,,k])=>inScope(a)&&(cfg[k]!==100||cfg[k+'Max']!==100))
  if(gaps.length){
   const line=node('div','','timingStrip')
   for(const [frame,ch,key,pct,from,to] of gaps.slice(0,6)){
    const play=button('',()=>listenHere(frame/80))
    play.append(node('strong','▶ '+groups[3][4].find(r=>r[0]===key)[1]+' '+ch),node('code',from+' → '+to+' ms · '+Math.round(pct)+'%'))
    line.append(play)
   }
   edges.append(line)
  }
  const choices=(T.vowels||[]).filter(([a,,key])=>key!=='vowel'&&(!selection||a/80>=selection[0]&&a/80<=selection[1]))
  if(choices.length){
   const line=node('div','','timingStrip')
   for(const [frame,c,key,pct,from,to] of choices.slice(0,6)){
    const label=timingLabel({at:frame/80,c})
    const play=button('',()=>listenHere(frame/80))
    const source=groups[3][4].find(r=>r[0]===key)?.[1]||key
    play.title=source+' · '+label
    play.append(node('strong','▶ '+label),node('code',from+' → '+to+' ms · '+(pct>0?'+':'')+Math.round(pct)+'%'))
    line.append(play)
   }
   edges.append(line)
   return
  }
 }
 if(tab===3&&!muted.has(tab)&&loaded.edits?.length){
  const picks=[],seen=new Set()
  for(const e of timingEdits(loaded.edits)){
   const key=timingLabel(e)
   if(seen.has(key))continue
   seen.add(key);picks.push(e)
   if(picks.length===4)break
  }
  if(picks.length){
   const line=node('div','','timingStrip')
   for(const e of picks.sort((a,b)=>a.at-b.at)){
    const play=button('',()=>listenHere(e.at))
    play.title=clock(e.at)+' · '+timingLabel(e)+ui(" · model ve son planı karşılaştır"," · compare model and final timing")
    let width=d=>Math.max(2,d/Math.max(e.from,e.to)*100)+'%'
    let bar=node('div','','timingMeter')
    for(const d of [e.from,e.to]){
     const stripe=node('div','');stripe.style.width=width(d);bar.append(stripe)
    }
    play.append(node('strong','▶ '+timingLabel(e)),bar,node('code',e.from+' → '+e.to+' ms'))
    line.append(play)
   }
   edges.append(line)
  }
 }
 if(active){
  let row=node('div','','row patternRow')
  let minus=button('−',()=>{seed=Math.max(0,seed-1);modify(true)}),plus=button('+',()=>{seed=(seed+1)>>>0;modify(true)})
  minus.title=ui("Önceki tekrar düzeni","Previous repeat pattern");plus.title=ui("Sonraki tekrar düzeni","Next repeat pattern")
  let pattern=node('input','');pattern.type='number';pattern.id='pattern';pattern.min=0;pattern.max=4294967295;pattern.value=seed;pattern.setAttribute('aria-label',ui("Desen","Pattern"))
  pattern.title=ui("Aynı sayı aynı şans çekilişini kullanır. Olasılıklar değişmez.","The same seed reproduces the same draws.")
  pattern.onchange=()=>{if(pattern.value!==''&&pattern.checkValidity()){seed=+pattern.value;modify(true)}else pattern.value=seed}
  row.append(node('small',ui("Desen","Pattern")),minus,pattern,plus)
  const controls=$('loopPages').firstChild
  controls?.querySelector('.patternRow')?.remove()
  if(controls)controls.insertBefore(row,controls.lastChild)
  let picks=events.slice().sort((a,b)=>+close(b.at)-+close(a.at))
  for(let e of picks){
   let q=button('▶ '+e.label,()=>listenHere(e.at));q.title=explainHit(e);q.append(node('span','/'+e.pair+'/ '+e.count+'×'+Math.round(e.len*1000)+' ms'));hits.append(q)
  }
  if(gapRejects.length)hits.append(node('small',ui('En az araya takılanlar · ','Excluded by gap · ')+gapRejects.join(' · ')))
  if(rejected.length)hits.append(node('small',ui("Atlandı · ","Skipped · ")+rejected.slice(0,3).map(e=>e.label+' /'+e.vowel+'/ '+(e.muted?ui("kapalı","off"):'−'+e.loss.toFixed(1)+' dB')).join(' · ')))
 }
}

function snapshot(){return {...speechOptions(),voice:$('voice').value,values:mix.slice(),style:0,seed,restricted,phones:[...phones],muted:order.filter(i=>muted.has(i)),synthesis:{...cfg,weights:cfg.weights.slice()}}}
// A working copy contains controls only. Named drafts survive closing the
// studio. Incoming messages and unnamed trials stay local to this tab.
const draftKey=(kind,id)=>'melt.work.'+kind+'.'+id
const draftStore=kind=>kind==='profile'?localStorage:sessionStorage
let publishedId=''
const savingVoices=new Set()
const installed=()=>MeltSpeech.library?.published||{}
function savedDesign(){
 if(current)return JSON.parse(localStorage.land8||'{}')[current]
 return publishedId?installed()[publishedId]:reading?.profile
}
function pendingProfile(kind,id,original){
 if(!id||!original)return original
 const key=draftKey(kind,id)
 try{
  const cached=JSON.parse(draftStore(kind).getItem(key)??sessionStorage.getItem(key))
  if(!cached)return original
  if(same(cached.original,original))return {...original,...cached.controls}
  // Carry unrelated edits across a published prosody update. A locally
  // changed step range remains a pair even when only one end was edited.
  const prior=cached.original,controls=cached.controls
  if(kind==='api'&&prior?.synthesis&&controls?.synthesis&&original.synthesis){
   const before={...prior.synthesis},after={...original.synthesis},draft={...controls.synthesis}
   for(const keys of [['jump','jumpMax'],['questionScope'],['questionLift'],['naturalEnd'],['quietMs']]){
    const untouched=keys.every(k=>draft[k]===prior.synthesis[k])
    for(const k of keys)if(k in original.synthesis){
     if(untouched)draft[k]=after[k]
     delete before[k];delete after[k]
    }
   }
   if(same({...prior,synthesis:before},{...original,synthesis:after}))return {...original,...controls,synthesis:draft}
  }
 }catch{}
 return original
}
function installedDraft(id){
 const original=installed()[id]
 return {...pendingProfile('api',id,original),current:'',draftName:original.name,publishedId:id}
}
function discardDraft(kind,id){
 const key=draftKey(kind,id)
 sessionStorage.removeItem(key)
 draftStore(kind).removeItem(key)
}
function draftSlot(){
 if(current)return ['profile',current]
 if(publishedId)return ['api',publishedId]
 if(reading?.id&&draftName===reading.profile.name)return ['voice',reading.voice]
 return ['new',draftName||'blank']
}
function rememberControls(controls){
 const [kind,id]=draftSlot()
 const original=kind==='new'?{}:savedDesign()
 if(!original)return
 if(!two&&kind!=='new'){discardDraft(kind,id);return}
 try{
  draftStore(kind).setItem(draftKey(kind,id),JSON.stringify({original,controls:{...controls,two:true}}))
 }catch(e){error(ui('Taslak saklanamadı. ','Draft storage failed. ')+e.message)}
}

// Record the result of an edit at the same boundary as the working copy.
// Transport, text, inbox and saved profiles never enter the edit stack.
const histories=new Map()
let edits,gesture=null
document.addEventListener('pointerdown',e=>{
 gesture=e.target.closest('input[type=range],.dualbar')?{}:null
},true)
window.addEventListener('blur',()=>{gesture=null})
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{gesture=null},true)
function syncHistory(){
 $('undoEdit').disabled=!edits?.past.length
 $('redoEdit').disabled=!edits?.future.length
 const option=$('profiles').selectedOptions[0]
 if(option?.dataset.label)option.textContent=option.dataset.label+(two?ui(' · taslak',' · draft'):'')
}
function recordControls(placement){
 const state={...snapshot(),chosen:{...chosen},pitchBefore04}
 const slot=draftKey(...draftSlot())
 let h=histories.get(slot)
 if(!h||edits!==h&&!same(h.now,state)){
  h={past:[],now:state,future:[],gesture:null}
  histories.set(slot,h)
  // A previously open tab may already carry edits from an older build.
  if(current&&two&&!localStorage.getItem(slot))rememberControls(state)
  if(histories.size>48)histories.delete(histories.keys().next().value)
 }else if(placement||!same(h.now,state)){
  if(placement||!gesture||h.gesture!==gesture){
   h.past.push({state:h.now,placement})
   if(h.past.length>80)h.past.shift()
  }
  h.now=state;h.gesture=gesture;h.future=[]
  rememberControls(state)
 }
 edits=h;syncHistory()
}
function stepEdit(redo){
 if(!edits)return
 const from=redo?edits.future:edits.past
 if(!from.length)return
 const to=redo?edits.past:edits.future
 const {state,placement}=from.pop()
 to.push({state:edits.now,placement});edits.now=state;edits.gesture=null
 if(placement)setPlacement(placement,redo)
 apply({...edits.now,current,draftName,publishedId})
 rememberControls(edits.now)
 audition()
 if($('mixDialog').open)$('mixer').click()
}
$('undoEdit').onclick=()=>stepEdit(false)
$('redoEdit').onclick=()=>stepEdit(true)
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return
 if(e.target.isContentEditable||e.target.closest('textarea,input:not([type=range]):not([type=checkbox]),dialog:not(#mixDialog)')||document.querySelector('dialog[open]:not(#mixDialog)'))return
 const key=e.key.toLowerCase()
 if(key!=='z'&&key!=='y')return
 e.preventDefault()
 if(!e.repeat)stepEdit(key==='y'||e.shiftKey)
})
function persist(placement){
 recordControls(placement)
 if(reading)return
 sessionStorage.meltBench17=JSON.stringify({...snapshot(),draftName,publishedId,otherDraft,pitchBefore04,part,tab,current,two,flow,speed,pos,zoom,left,follow,selection,page,chosen,muted:[...muted]})}
window.addEventListener('pagehide',()=>{if(passages.length)persist()})
function unpack(s){
 let cfg={...base,...MeltLayers.migrate(s.synthesis,s.muted)}
 cfg.weights=MeltSpeech.weights(cfg,s.voice,speechKey)
 for(let k of ['other','third','color','blend','trimTail'])delete cfg[k]
 if(s.synthesis?.jumpMax==null)cfg.jumpMax=cfg.jump
 if(s.synthesis?.vowel&&s.synthesis.vClass==null)cfg.vClass=0
 let mix=Array.from(Object.assign(defaults.slice(),s.values||baseMix))
 if(!mix[87])mix[87]=mix[35]
 if(!s.synthesis&&[1,3,5].includes(voices.indexOf(s.voice)))cfg.root=cfg.center=120
 if(s.values?.length<57){
  mix[49]=mix[2];mix[50]=Math.max(0,mix[3]-(mix[48]||0));mix[3]=Math.min(130,mix[3]+(mix[48]||0));mix[51]=mix[9];mix[52]=mix[27];mix[53]=mix[26]
 }
 return {cfg,mix}
}
function apply(s){
 $('undo').hidden=true
 const key=MeltSpeech.mode(s)
 displayModel(key);pitchBefore04=s.pitchBefore04||null
 publishedId=s.publishedId&&Object.hasOwn(installed(),s.publishedId)?s.publishedId:''
 current=s.current||'';draftName=s.draftName||'';chosen={...s.chosen}
 muted.clear();for(let i of s.muted||[])if(order.includes(i))muted.add(i)
 ;({cfg,mix}=unpack(s))
 $('legacy').hidden=!cfg.mode
 if(cfg.mode)$('legacy').textContent=ui("Eski deney açık · ","Legacy experiment active · ")+modes[cfg.mode]+ui(" · kapat"," \u00b7 close")
 seed=s.seed??4;restricted=+s.restricted||0;phones=s.phones||[]
 $('voice').value=s.voice||voices[0];if($('voice').selectedIndex<0)$('voice').selectedIndex=0
 two=!!s.two;list(true);panel()
}
function modify(refresh,key,placement){
 if(!refresh)demo?.refresh(key&&codec.test(key)?40:270)
 two=true;mode='b';if(refresh)panel();else summary()
 persist(placement)
 if(loaded&&loaded.hash===JSON.stringify(payload())){clearTimeout(timer);pending=null;job++;sendMix();$('signal').disabled=$('spectrum').disabled=false;$('runstate').className='';$('runstate').textContent=listeningTo()+ui(' · canlı',' · live');$('wav').disabled=$('ear').disabled=false}
 else request(refresh?0:270)
}
function payload(id=part){
 let a=mode==='a'?reference:null
 let options=a?MeltLayers.effective(a.cfg,a.mix,new Set(a.muted||[])).design:
  mode==='a'?{...base,questionScope:0,trimTail:0}:MeltLayers.effective(cfg,mix,muted).design
 const optionsText={...scriptSettings(),...directionPayload()}
 return {...(a?MeltSpeech.fields(MeltSpeech.mode(a)):speechOptions()),text:passages[id].text,dictionary:Readings.revision,paragraphEnd:!!passages[id+1]?.p,design:options,opts:[0,0,0,a?Math.max(0,voices.indexOf(a.voice)):$('voice').selectedIndex,0,-1,0,0],v14:true,trace:true,...optionsText}
}
function settings(){
 if(mode==='a'&&reference)return MeltLayers.effective(reference.cfg,reference.mix,new Set(reference.muted||[])).values
 return mode==='a'?baseMix.slice():MeltLayers.effective(cfg,mix,muted).values
}
function params(r=loaded,visible=true){
 let p=settings(),e=new Engine(24000),m=r.m
 let a=mode==='a'?reference:null
 let pattern=a?.seed??seed

 e.set({params:p,seed:pattern});e.ev=m
 const zones=r.zones||[]
 const wordParams=i=>zones.find(z=>i>=z.from&&i<z.to)?.p||p
 let plan=makePlan(e,m,r.x,visible?selection:null,a?.restricted??restricted,new Set(a?.phones??phones),mode==='a'&&!a,{
  previous:r.previous,wordParams:zones.length?wordParams:null,inspect:visible,language:speechOptions().language,
  wordStutters:(a?a.cfg:cfg).wordStutters,here:mode==='b'?hereMarks():null
 },visible&&loop)
 if(visible){
  r.eligiblePairs=plan.eligiblePairs
  gapRejects=plan.conflicts.map(i=>m[i][0])
  rejected=plan.skipped.map(q=>({...q,label:m[q.i][0]}))
  events=Object.entries(plan.reps).map(([i,b])=>{
   e.p=wordParams(+i)
   let v=e.grain(+i,b),at=(m[i][1]+b[2]+(b[6]||0))/1000
   return {i:+i,at,odds:plan.odds[i],label:m[i][0],pair:b[1],tape:v.tape,len:v.length/24000,count:v.n,gap:v.rest/24}
  })
  rev++
 }
 return {params:p,zones,seed:pattern,plan,loop:visible&&loop?(selection||[0,r.x.duration]):null,speed}
}
function packet(r,visible){
 if(!visible)r.previous=previousTime()
 return {...params(r,visible),lab:r.part,left:r.x.getChannelData(0),right:r.x.getChannelData(1),ev:r.m,running:visible?playing:true,point:visible?pos:0,continuing:!visible}
}
function sendMix(){
 if(!loaded)return
 work.port.postMessage(params());report();summary();paintWords()
 if(queued&&!loop)work.port.postMessage({ahead:packet(queued,false)})
 warm()
}
function previousTime(){
 let last=events.at(-1)
 return (last?last.at*1000:loaded.previous??-1e8)-loaded.x.duration*1000
}
function discardNext(){queued=null;navId++;work?.port.postMessage({ahead:null})}
// Script playback wraps. One-off readings and inbox items finish and release the player.
function followingPassage(){
 if(loaded.after<passages.length)return loaded.after
 return reading?null:0
}
function canChain(){return playing&&flow==='next'&&!selection&&loaded&&followingPassage()!==null}
async function warm(){
 if(!canChain()||(followingPassage()===loaded.part&&!waitEnd)||loaded.hash!==JSON.stringify(payload())||queued||preflight)return
 let ticket=navId,id=followingPassage(),req=payload(id)
 preflight=ticket+1
 try{
  let {r}=await obtain(req,id,()=>ticket!==navId)
  if(ticket!==navId||!loaded||followingPassage()!==id||selection||flow!=='next'||r.hash!==JSON.stringify(payload(id)))return
  queued=r
  if(waitEnd&&playing)adopt(r,0,false)
  else work.port.postMessage({ahead:packet(r,false)})
 }catch(ex){
  if(ticket===navId){$('err').textContent=ui("Sonraki pasaj bekliyor · ","Next passage pending · ")+ex.message;if(waitEnd)pause()}
 }finally{
  preflight=null
  if(ticket!==navId&&!queued)warm()
 }
}
function labelPart(){
 readStatus()
 if(loaded){
  refreshChapter()
  priorParts.set(loaded.after,loaded.first)
 }
 $('pieces').value=String(part);$('prev').disabled=!(loaded?.first??part);$('next').disabled=(loaded?.after??part+1)>=passages.length
}
function adopt(r,p,started){
 if(!started)r.previous=previousTime()
 queued=null;part=r.part;pos=p;loaded=r;waitEnd=false;zoom=1;left=0;follow=true;navId++
 if(started)params();else work.port.postMessage(packet(r,true))
 labelPart();persist();updateWords();summary();report()
 $('runstate').textContent=ui("Akış · ","Continuous · ")+(part+1)+' / '+passages.length
 warm()
}
async function setup(){
 ctx=new AudioContext({sampleRate:24000})
 await ctx.audioWorklet.addModule($('engineScript').src)
 work=new AudioWorkletNode(ctx,'melt',{numberOfOutputs:4,outputChannelCount:[1,1,1,1]})
 work.connect(ctx.destination,0);work.onprocessorerror=()=>error(ui("Ses motoru durdu","Audio engine stopped"))
 work.port.onmessage=({data:[p,i,s,id,ended]})=>{
  if(!loaded)return
  if(id!==part){
   if(queued?.part===id)adopt(queued,p,true)
   else return
  }
  // A position update can already be in flight when Stop resets the playhead.
  if(!playing)return
  if(ended){
   if(canChain()){
    waitEnd=true
    if(queued)adopt(queued,0,false)
    else{$('runstate').textContent=ui("Sonraki pasaj hazırlanıyor","Preparing next passage");warm()}
   }else if(reading&&flow==='next'&&!selection){stopReading();Inbox.ended()}
   else{pause();seek(0);if(!reading?.id||loaded.after===passages.length)Inbox.ended()}
   return
  }
  pos=p;mark(Math.max(0,i-1))
 }
}
// Stitch the original takes after synthesis. Token clocks and step draws
// remain local to each request. Cached records are never shifted in place.
function joinTakes(takes,id,hash){
 let x=ctx.createBuffer(2,takes.reduce((n,t)=>n+t.x.length,0),ctx.sampleRate),m=[],offset=0
 const zones=[]
 let tr={event:takes[0].tr.event,oscLimited:0,eligible:0,groups:[],steps:[],landings:[],questions:[],asides:[],vowels:[],gaps:[],boundaryPitch:[],cuts:[],joins:[],breaks:[],release:[]}
 let meta={...takes[0].m[0][11],trace:tr,render:0,phonemes:''}
 for(let src of takes){
  let t=src.tr,ms=1000*offset/ctx.sampleRate,frame=tr.f?.length||0
  if(offset){tr.joins.push(ms);meta.phonemes+='__'}
  for(let i=0;i<2;i++)x.copyToChannel(src.x.getChannelData(i),i,offset)
  for(const z of src.zones||[])zones.push({...z,from:z.from+m.length,to:z.to+m.length,lo:z.lo+offset,hi:z.hi+offset})
  for(let [j,row] of src.m.entries()){
   let w=row.slice();w[1]+=ms;w[2]+=ms
   if(w[6]){w[6]=w[6].slice();for(let i of [0,1,3])w[6][i]+=ms;w[6][2]+=m.length-j}
   w[14]=passages[src.part].anchor+j;m.push(w)
  }
  meta.phonemes+=src.m[0][11].phonemes;meta.render+=src.m[0][11].render
  for(let k of ['base','target','f','preLimit','osc','n','before','raw','ticks','asr0','asr'])if(t[k])(tr[k]??=[]).push(...t[k])
  for(let [key,n] of [['gaps',1],['boundaryPitch',2],['vowels',1],['groups',2],['steps',4],['landings',2],['questions',2],['asides',2],['release',2]])for(let values of t[key]||[])tr[key].push(values.map((v,i)=>i<n?v+frame:v))
  tr.oscLimited+=t.oscLimited||0
  tr.eligible+=t.eligible||0
  if(t.vowelTail)tr.vowelTail=[ms+t.vowelTail[0],...t.vowelTail.slice(1)]
  if(t.cutMs!=null)tr.cuts.push([ms+t.cutMs,ms+1000*src.x.duration])
  offset+=src.x.length
 }
 m[0][11]=meta
 return {x,m,tr,zones,part:id,first:takes[0].part,after:takes.at(-1).part+1,hash}
}
const priorParts=new Map()
async function obtain(req,id,stale=()=>false){
 const takes=[],hash=JSON.stringify(req)
 let memo=true,seconds=0,next=id,first=id
 async function take(i){
  const {directions=[],...plain}=req
  const query={...plain,text:passages[i].text,paragraphEnd:!!passages[i+1]?.p}
  const {r,memo:hit}=await obtainOne(query,i)
  memo=memo&&hit
  const regions=[],anchor=passages[i].anchor
  for(const edit of directions){
   const from=Math.max(0,edit.start-anchor),to=Math.min(r.m.length,edit.end-anchor+1)
   if(from>=to||stale())continue
   // A dictionary change must never move a local edit onto unrelated words.
   if(r.m.slice(from,to).some((w,j)=>w[0]!==edit.words[edit.anchors.indexOf(anchor+from+j)]))continue
   let alt={...query,design:edit.design}
   if(edit.fields.pitchEnd!=null&&edit.design.pitchEnd)alt.rampWords=[from,to]
   const other=await obtainOne(alt,i)
   memo=memo&&other.memo
   regions.push({...edit,from,to,take:other.r})
  }
  return regions.length?spliceDirections(r,regions):r
 }
 if(reading||trial()||req.language==='tr'||localStorage.meltScriptEN||singlePassage){
  const src=await take(id)
  if(stale())return {}
  return {r:joinTakes([{...src,part:id}],id,hash),memo}
 }
 while(next<passages.length&&seconds<15){
  let src=await take(next++)
  if(stale())return {}
  takes.push(src);seconds+=src.originalDuration??src.x.duration
 }
 // Look ahead near the end so continuous playback never repeats the tail.
 if(next>=passages.length-3&&next<passages.length){
  let tail=[],remaining=0
  for(let i=next;i<passages.length&&remaining<15;i++){
   let src=await take(i)
   if(stale())return {}
   tail.push(src);remaining+=src.originalDuration??src.x.duration
  }
  if(remaining<15){takes.push(...tail);seconds+=remaining}
 }
 // A direct jump to a very short final passage needs leading context.
 while(seconds<15&&first>0){
  let src=await take(--first)
  if(stale())return {}
  takes.unshift(src);seconds+=src.originalDuration??src.x.duration
 }
 return {r:joinTakes(takes,id,hash),memo}
}
function groupLabel(){
 if(!loaded)return ''
 let label=i=>String(i).padStart(3,'0')
 return label(loaded.first+1)+(loaded.after>loaded.first+1?'–'+label(loaded.after):'')
}
async function obtainOne(req,id){
  let hash=JSON.stringify(req),r=cache.get(hash),memo=!!r
  if(!r){
   let res
   if(reading)res=await fetchData(req)
   else try{
    const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(hash)))).join('-')
    let storage=await caches.open('melt-lab-31.2'),url='/lab-entry/'+hex
    res=await storage.match(url)
    if(!res)res=await fetchData(req,storage,url);else memo=true
   }catch(ex){if(ex.sent)throw ex;res=await fetchData(req)}
   let b=await res.arrayBuffer(),len=new DataView(b).getUint32(0,true),m=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,len)))
   let x=await ctx.decodeAudioData(b.slice(len+4))
   r={x,m,hash,part:id,tr:m[0][11].trace}
   if(!r.tr)throw Error(ui("Anatomi verisi eksik","Missing analysis data"))
   cache.set(hash,r);if(cache.size>14)cache.delete(cache.keys().next().value)
  }

 return {r:{...r,part:id},memo}
}
function mark(i){
 if(highlight===i)return
 let box=$('phrase');box.children[highlight]?.classList.remove('on');let el=box.children[i];highlight=i
 if(!el)return
 el.classList.add('on')
 if(!box.hidden&&!box.matches(':hover')&&!drag){
  const r=el.getBoundingClientRect(),area=box.getBoundingClientRect()
  if(r.top<area.top||r.bottom>area.bottom)box.scrollTop+=r.top-area.top-6
 }
}
function stopReading(){
 pause();discardNext();waitEnd=false;selection=null;loop=flow==='repeat'
 if(part&&reading)switchPart(0)
 else if(loaded){sendMix();seek(0)}
}
$('halt').onclick=()=>{Inbox.disable();stopReading()}
function pause(){playOnDirection=false;const active=playing;playing=false;refreshLine();if(active)Inbox.hold();work?.port.postMessage({running:false});$('play').textContent=ui("▶ Dinle","▶ Play")}
function play(){
 ctx.resume();demo?.stop();stopVowels();playing=true;refreshLine();Inbox.resumed();$('play').textContent=ui("Ⅱ Duraklat","Ⅱ Pause")
 if(loaded){
  if(waitEnd&&queued)adopt(queued,0,false)
  else if(!waitEnd)work.port.postMessage({running:true})
  warm()
 }
 if(!loaded&&!rendering&&!pending)request(0)
}
function seek(t){
 if(!loaded)return
 pos=limit(t,0,loaded.x.duration-.005);waitEnd=false;follow=true
 if(selection&&(pos<selection[0]||pos>selection[1])){selection=null;syncFlow()}
 work.port.postMessage({jump:pos})
 mark(Math.max(0,loaded.m.findLastIndex(m=>m[1]<=pos*1000)))
}
function updateWords(){
 refreshPairs()
 let box=$('phrase')
 box.scrollTop=0;box.replaceChildren(...loaded.m.map(([name,a,b],i)=>{
  let q=button(name,e=>{
   if(consumeWordClick(e))return
   if(e.shiftKey){Readings.open(name);return}
   seek(Math.max(0,a/1000-.12))
      if(!playing)play()
  })
  q.oncontextmenu=e=>{
   if(mode==='b'&&loaded?.m[i]?.[12]?.[3]?.length){e.preventDefault();openStutter(i)}
  }
  q.title=ui('Sürükle · Döngü  /  Sağ tık · Takılma  /  Shift + tık · Telaffuz','Drag to loop  /  Right-click to stutter  /  Shift + click to pronounce')+' · '+loaded.m[i][10]+' · '+Math.round(b-a)+' ms'
  q.dataset.word=i;q.dataset.original=q.title
  return q
 }))
 paintWords();highlight=-1;mark(Math.max(0,loaded.m.findLastIndex(m=>m[1]<=pos*1000)))
}
function paintWords(){
 let hits=new Map(events.map(e=>[e.i,e]))
 Array.from($('phrase').children).forEach((b,i)=>{
  b.classList.toggle('target',hits.has(i))
  const m=loaded?.m[i]
  b.classList.toggle('directed',!!loaded?.zones?.some(z=>i>=z.from&&i<z.to))
  b.classList.toggle('placed',mode==='b'&&!!m&&!!(hereMarks()?.has(m[14])||cfg.wordStutters?.some(r=>r.word===tokenOf(m))))
  b.title=hits.has(i)?explainHit(hits.get(i))+'\n'+b.dataset.original:b.dataset.original
 })
}
function mapTime(from,to,t){
 if(!from||!t||from.part!==to.part)return 0
 let a=from.tr.ticks,b=to.tr.ticks,l=0,h=0
 if(from.first!==to.first)return t/from.x.duration*to.x.duration
 for(let i=0;i<Math.min(a.length,b.length);i++){
  if(t*40<l+a[i])return (h+(t*40-l)*b[i]/a[i])/40
  l+=a[i];h+=b[i]
 }
 return to.x.duration
}
function install(result){
 let old=loaded
 pos=mapTime(old,result,pos)
 if(selection){
  selection=selection.map(t=>mapTime(old,result,t))
  if(selection[1]-selection[0]<.02){selection=null;loop=flow==='repeat'}
 }
 if(pos>=result.x.duration-.001)pos=selection?.[0]||0
 if(old&&old.part===result.part){
  result.previous=old.previous
  if(zoom>1){
   let ratio=limit((left+old.x.duration*.5/zoom)/old.x.duration,0,1)
   let mid=mapTime(old,result,old.x.duration*ratio)
   zoom=limit(zoom,1,Math.min(40,result.x.duration/.28))
   left=limit(mid-result.x.duration*.5/zoom,0,result.x.duration*(1-1/zoom))
  }
 }
 loaded=result;waitEnd=false;labelPart()
 if(rehydrate){
  let r=rehydrate;rehydrate=null
  if(r.word)r=cueRegion(result,r.word)
  pos=limit(r.pos||0,0,result.x.duration-.01)
  if(r.selection?.[1]<=result.x.duration)selection=r.selection
  loop=!!selection||flow==='repeat';zoom=r.zoom||1;left=r.left||0;follow=r.follow??true
 }
 work.port.postMessage(packet(result,true))
 updateWords();report();summary();persist();warm()
}
function symbol(ch){return ({A:'eɪ',I:'aɪ',O:'oʊ',W:'aʊ',Y:'ɔɪ',T:'ɾ'})[ch]||ch}
const loopOpen=new Set()
function foldLoop(label,key){
 let box=node('details','','oscFold'),s=node('summary','')
 s.append(node('span',label));box.append(s)
 box.open=loopOpen.has(key)
 box.ontoggle=()=>{if(!box.open&&demo&&box.contains(demo.hint))closeDemo();if(box.isConnected){if(box.open)loopOpen.add(key);else loopOpen.delete(key)}}
 $('fields').append(box)
 return box
}
function refreshPairs(){
 const root=$('pairFilter')
 if(!root)return
 const label=node('label',ui('Ses çiftleri','Sound pairs'),'space'),sel=node('select','')
 sel.id='pairRule'
 for(const option of (en?['All pairs','Only selected','Exclude selected']:['Tüm çiftler','Sadece seçilenler','Seçilenler hariç']))sel.add(new Option(option))
 sel.selectedIndex=restricted
 sel.onchange=()=>{restricted=sel.selectedIndex;refreshPairs();modify(false,'p86')}
 label.append(sel);root.replaceChildren(label)
 if(!restricted)return
 const box=node('div','','pairChips'),counts=new Map(phones.map(ph=>[ph,0]))
 for(const m of loaded?.m||[])if(!/\d/.test(m[0]))for(const [,ph] of pairs(m))counts.set(ph,(counts.get(ph)||0)+1)
 for(const [ph,count] of [...counts].sort()){
  const b=button(ph+' · '+count,()=>{
   phones=phones.includes(ph)?phones.filter(v=>v!==ph):[...phones,ph]
   b.setAttribute('aria-pressed',String(phones.includes(ph)));modify(false,'p86')
  })
  b.setAttribute('aria-pressed',String(phones.includes(ph)));box.append(b)
 }
 root.append(box)
}
// One-off direction belongs to the open script and voice in this tab.
// No script text, word position or one-off mark enters a character export.
const placements=new WeakMap()
function hereMarks(create=false){
 const slot=draftKey(...draftSlot())
 if(create&&!placements.has(passages))placements.set(passages,new Map())
 const slots=placements.get(passages)
 if(create&&!slots.has(slot))slots.set(slot,new Map())
 return slots?.get(slot)
}
const tokenOf=m=>MeltLayers.stutterWord(m[0],speechOptions().language)
const spansOf=m=>m?.[12]?.[3]||[]
function setPlacement({slot,anchor,before,after},forward){
 const item=forward?after:before
 if(item)slot.set(anchor,item);else slot.delete(anchor)
}
function updateRule(word,replacement){
 const rules=(cfg.wordStutters||[]).filter(r=>r.word!==word)
 if(replacement)rules.push(replacement)
 if(rules.length)cfg.wordStutters=rules
 else delete cfg.wordStutters
}
function showWordRules(){
 const box=foldLoop(ui('Kelime kuralları','Word rules')+' · '+cfg.wordStutters.length,'rules')
 for(const rule of cfg.wordStutters){
  const row=node('div','','space wordRule')
  const label=node('label',rule.word+' · '+ui('Hece ','Syllable ')+(rule.syllable+1))
  const chance=node('input',''),pct=node('output',rule.chance+'%')
  chance.type='range';chance.min=0;chance.max=100;chance.value=rule.chance
  chance.setAttribute('aria-label',rule.word+' · '+ui('Olasılık','Chance'))
  chance.oninput=()=>{
   cfg.wordStutters=cfg.wordStutters.map(r=>r.word===rule.word?{...r,chance:+chance.value}:r)
   paintRange(chance);pct.textContent=chance.value+'%';modify(false,'p86')
  }
  paintRange(chance)
  const remove=button(ui('Kaldır','Remove'),()=>{updateRule(rule.word);modify(true)})
  remove.setAttribute('aria-label',remove.textContent+' '+rule.word)
  row.append(label,chance,pct,remove);box.append(row)
 }
}
$('direct').onclick=openDirection
$('wordStutter').onclick=()=>openStutter()
function openStutter(index){
 if(!loaded||mode!=='b'||loaded.hash!==JSON.stringify(payload()))return
 const src=loaded
 // Prefer overlap with a dragged selection. A stationary cursor just picks a word.
 const overlap=(a,b)=>Math.max(0,Math.min(b,selection[1]*1000)-Math.max(a,selection[0]*1000))
 const best=weights=>weights.indexOf(Math.max(...weights))
 const fromSelection=index==null&&selection
 const i=index??(selection?best(src.m.map(m=>overlap(m[1],m[2]))):Math.max(0,highlight))
 const m=src.m[i],spans=spansOf(m)
 if(!spans.some(v=>v[2]>0)){$('err').textContent=ui('Bu kelimenin hece süreleri yok.','No syllable timing for this word.');return}
 const word=tokenOf(m),anchor=m[14],slot=hereMarks(true)
 const here=slot.get(anchor),rule=cfg.wordStutters?.find(r=>r.word===word)
 const dialog=$('syllableDialog')
 const wasPlaying=playing
 pause()
 const header=node('div','','space'),title=node('h2',ui('Takılma','Stutter')+' · '+m[0])
 title.id='stutterTitle'
 header.append(title,button(ui('Kapat','Close'),()=>dialog.close()))
 const syllables=node('div','','row syllableChips'),scope=node('div','','row stutterScope')
 const one=button(ui('Yalnız burada','Here only'),()=>choose(false))
 const every=button(ui('Her “','Every “')+word+'”',()=>choose(true))
 scope.append(one,every)
 const probability=node('label','','row stutterChance')
 const slider=node('input',''),pct=node('output','')
 slider.type='range';slider.min=0;slider.max=100
 slider.oninput=()=>{pct.textContent=slider.value+'%';paintRange(slider)}
 probability.append(ui('Olasılık','Chance'),slider,pct)
 const note=node('p',''),notice=node('small',''),actions=node('div','','row stutterActions')
 const remove=button(ui('Kaldır','Remove'),()=>finish(true))
 const enable=muted.has(7)||mix[86]
 const apply=button(enable?ui('Takılmayı aç ve dinle','Enable stutter & hear'):ui('Uygula ve dinle','Apply & hear'),()=>finish(false),'primary')
 actions.append(remove,apply)
 const selected=fromSelection?best(spans.map(([,a,b])=>overlap(m[1]+a,m[1]+a+b))):-1
 let everyWord=false,syllable=0,applied=false
 function pick(j){
  syllable=j
  for(const [k,chip] of [...syllables.children].entries())chip.setAttribute('aria-pressed',String(k===j))
 }
 for(const [j,[name,,ms]] of spans.entries()){
  const chip=button('/'+name+'/',()=>pick(j))
  chip.disabled=ms<=0;chip.append(node('small',ms+' ms'));syllables.append(chip)
 }
 function choose(all){
  everyWord=all
  const current=all?rule:here
  one.setAttribute('aria-pressed',String(!all));every.setAttribute('aria-pressed',String(all))
  probability.hidden=!all;remove.hidden=!current
  slider.value=rule?.chance??100;slider.oninput()
  const j=selected>=0?selected:(current?.syllable??syllable)
  pick(spans[j]?.[2]>0?j:spans.findIndex(v=>v[2]>0))
  note.textContent=all?
   ui('Bu kelimenin her geçişinde ayrı bir çekiliş. Sese eklemek için profili kaydet.','One draw per occurrence. Save the voice to use this rule in other texts.'):
   ui('Yalnızca bu geçiş. WAV’a eklenir. Metni değiştirince veya yenileyince silinir.','Only this occurrence. Included in the WAV. Editing the text or reloading clears the mark.')
  const ok=MeltLayers.validWordStutters([{word,syllable:0,chance:100}],speechOptions().language)
  apply.disabled=all&&(!ok||(!rule&&cfg.wordStutters?.length>=32))
  notice.textContent=apply.disabled?ui('Geçerli bir kelime ve en fazla 32 kural gerekli.','Choose a complete word. Limit of 32 rules.'):
   all&&here?ui('Buradaki işaret de kelime kuralına dönüşür.','This also replaces the local mark with the rule.'):
   enable?ui('Takılma katmanı bu ses için açılacak.','This turns on the Stutter layer for this voice.'):
   ui('Süre, tekrar ve efektler Takılma katmanından gelir. Elle seçilen heceler önceliklidir.','Uses Stutter timing and effects. Takes priority over automatic repeats.')
 }
 function finish(deleting){
  if(src!==loaded||slot!==hereMarks()){dialog.close();return}
  applied=true;dialog.close()
  const item=deleting?null:{word,syllable,chance:everyWord?+slider.value:100}
  if(everyWord)updateRule(word,item)
  const placement=(!everyWord||here&&item)?{slot,anchor,before:here,after:everyWord?null:item}:null
  if(placement)setPlacement(placement,true)
  if(item){mix[86]=0;muted.delete(7)}
  selection=null;loop=flow==='repeat';discardNext()
  modify(true,null,placement)
  seek(Math.max(0,m[1]/1000-.28));play()
 }
 dialog.onclose=()=>{if(!applied&&wasPlaying&&loaded===src)play()}
 dialog.replaceChildren(header,node('small',ui('Hece seç','Pick a syllable')),syllables,scope,probability,note,notice,actions)
 choose(!!rule&&!here)
 dialog.showModal()
}
function loopFields(){
 let p=mix,box=$('fields')
 let active=hasRepeatChance()
 const styleIdx=p[86]||!active?-1:p[84]===100?p[85]?0:3:p[84]===0?1:2
 const kind=node('div','','oscButtons')
 for(let [idx,label] of [[0,ui("Ünlüde teyp","Vowel tape")],[1,ui("Hece tekrarı","Syllable repeat")],[3,ui("Ses çiftinde teyp","Sound pair tape")]]){
  let b=button(label,()=>{
   muted.delete(7)
   if(!active)for(let [k,v] of Object.entries(groups[7][3][idx][1]))set(k,v)
   p[84]=idx===1?0:100;p[85]=idx===0?1:0;p[86]=0
   modify(true)
  },styleIdx===idx?'on':'')
  b.title=active?ui("Hangi kelimelerin seçildiğini ve süreleri korur.","Keep the selected words and durations."):ui("İlk deneme için bu türe uygun başlangıç değerlerini açar.","Apply starting settings for this type.")
  kind.append(b)
 }
 kind.append(button(ui("Yeniden dağıt","Shuffle"),()=>{seed=(seed+1)>>>0;modify(true)}))
 $('loopPages').replaceChildren(kind)
 $('explain').textContent=muted.has(7)?ui("Takılma kapalı. Duymak için soldan aç.","Stutter is off. Enable it on the left."):styleIdx<0?ui("Başlamak için bir tekrar türü seç.","Choose a repeat type."):[
  ui("Kelimedeki belirgin bir ünlünün ortasında döner. Sonra kaldığı yerden devam eder.","Loop inside a prominent vowel, then resume in place."),
  ui("Kısa bir sesi tekrarlar, sonra aynı yerden normal okumaya döner.","Repeat a short fragment and continue the word."),
  ui("Hece tekrarı ve teyp birlikte açık. Karışım oranını Ses ve efektler bölümünden ayarla.","Syllable and tape modes are both active. Set their mix under Sound and effects."),
  ui("Seçilen iki sesin birleştiği yerde döner, sonra kaldığı yerden devam eder.","Loop around the selected sound transition and resume.")
 ][styleIdx]
 let add=(el,k)=>el.append(makeField(groups[7][4].find(r=>r[0]===k)))
 for(let k of ['p87','p49','p36','p4','p91'])add(box,k)
 let note=node('small','','rarity');note.id='rarity';box.append(note)
 if(cfg.wordStutters?.length)showWordRules()
 let where=foldLoop(ui("Aday sesler","Candidate sounds"),'where')
 for(let k of ['p0','p1','p74','p75','p76','p83'])add(where,k)
 const filter=node('div','','pairFilter')
 filter.id='pairFilter';where.append(filter)
 refreshPairs()
 let rounds=foldLoop(ui("Tur arası boşluk ve seviye","Loop gap and level"),'rounds')
 for(let k of ['p50','p51','p47'])add(rounds,k)
 let source=foldLoop(ui("Ses ve efektler","Sound and effects"),'source')
 for(let k of ['p84','p85'])add(source,k)
 sourceFields(false,source)
 for(let [section,id] of [[where,'candidates'],[rounds,'gaps'],[source,'fx']]){
  let status=node('small','')
  status.id='loop_'+id;section.firstChild.append(status)
 }
}
function rarityNote(){
 if(tab!==7||!$('rarity'))return
 $('loop_candidates').textContent=[0,1,74,75,76,83].filter(i=>mix[i]).length+ui(" / 6 açık"," / 6 on")
 $('loop_gaps').textContent=mix[50]+'–'+mix[3]+ui(" ms · her turda −%"," ms · decay per loop −%")+mix[47]
 $('loop_fx').textContent=ui("Teyp %","Tape %")+mix[84]+(mix[84]&&mix[85]?ui(" · ünlü içinde"," · inside vowel"):'')
 let data=[]
 for(let m of loaded?.m||[]){
  let z=repeatZipf(m)
  if(!z||muted.has(7)||mix[86]||hereMarks()?.has(m[14])||cfg.wordStutters?.some(r=>r.word===tokenOf(m)))continue
  for(let [g] of pairs(m)){
   let q=mix[[0,0,1,74,75,76,83][g]]/100
   if(q>0&&q<1)data.push({z,name:m[0]+(m[12][0]===0?' ∅':''),q,v:repeatChance(m,mix,g)})
  }
 }
 data.sort((a,b)=>a.z-b.z)
 let samples=[data[0],data.at(-1)].filter((x,i,a)=>x&&a.indexOf(x)===i)
 let fmt=x=>+(x*100).toFixed(1)+'%'
 $('rarity').textContent=!mix[91]?ui('Kapalı · %0. Artırınca nadir sözcükler yakın adayların önüne geçebilir.','Off at 0%. Raise to favour rare words when two hits are close.'):samples.length?ui("Ses çifti başına şans · ","Chance per sound pair · ")+samples.map(x=>x.name+' '+fmt(x.q)+' → '+fmt(x.v)).join('   /   '):ui("Bu seçimde sıklıkla değişen aday yok.","No candidates change with frequency here.")
 if(mix[91]&&samples.some(q=>q.name.includes('∅')))$('rarity').append(ui(' · ∅ sıklık listesinde yok',' · ∅ unlisted word'))

}
// A template uses the same complete, ordered layer snapshot as a user save.
// Always read the shipped design, independent of edits to the published voice.
function layerOptions(i){
 const saved=layerBank(i)
 if(i!==3)return saved
 const templates=MeltSpeech.library.templates||{}
 const rows=[['Model',{},ui('Modelin süreleri','Original timing')],
  ['Flow',templates['serona-flow'],ui('Uzun vurgular','Long stresses')],
  ['Relay',templates['entropy-relay'],ui('Kısa ve net','Short and crisp')],
  ['Veil',templates['viera-veil'],ui('Bağlı söyleyiş','Connected phrasing')]]
 return rows.filter(([,cfg])=>cfg).map(([name,design,caption])=>{
  // Keep older personal saves addressable even when their names overlap.
  while(saved.some(r=>r.name===name))name+=' · MELT'
  const value=Object.fromEntries(keyset(i).map(k=>[k,design[k]??initial(k)]))
  if(isTR())for(const k of keyset(i))if(k.startsWith('aside'))value[k]=initial(k)
  return {name,value,caption}
 }).concat(saved)
}
function articulationButtons(box){
 const rows=layerOptions(3)
 const grid=node('div','','artPresets')
 for(const {name,value:v,caption} of rows){
  const b=button('',()=>loadLayer(name))
  b.dataset.preset=name
  const range=k=>v[k]+(v[k]===v[k+'Max']?'':'…'+v[k+'Max'])+'%'
  b.append(node('strong',name),node('small',caption||ui('Kişisel','Saved')),
   node('span',v.rate+'%  ·  '+range('vowel')))
  b.title=[name,...['rate','memory','n','vClass','vowel','commaVowel','endVowel','listVowel','asideVowel','asidePitch','commaTime','sentenceTime','numberTime','paragraphTime'].filter(k=>!isTR()||!k.startsWith('aside')).map(k=>{
   const [,title,min,,,unit]=groups[3][4].find(row=>row[0]===k)
   const x=v[k],y=v[k+'Max']
   return title+' '+(Array.isArray(min)?min[x]:x+(y!=null&&y!==x?'…'+y:'')+unit)
  })].join('\n')
  grid.append(b)
 }
 box.append(grid,node('small',ui('Hız · ünlü süresi. Önayarı kaydet yeni bir düğme ekler.','Speed · vowel length. Save preset adds a new button.'),'recipeTip'))
}
function renderRecipes(examples){
 let box=$('choices'),label=$('recipeLabel')
 box.replaceChildren()
 if(tab===4||tab===5){label.hidden=box.hidden=true;return}
 label.hidden=false
 if(label.dataset.id!==String(tab)){
  label.dataset.id=String(tab);box.hidden=true
 }
 function sync(){label.textContent=(box.hidden?'▸ ':'▾ ')+ui("Hazır ayarlar","Presets");label.setAttribute('aria-expanded',String(!box.hidden))}
 label.onclick=()=>{box.hidden=!box.hidden;sync();if(tab===3)syncLayer()};sync()
 if(tab===3){articulationButtons(box);return}
 let tip=node('small','','recipeTip')
 for(let [name,obj] of examples){
  let index=tab,reset=[0,1,6,7].includes(index)
  let values=reset?Object.fromEntries(keyset(index).map(k=>[k,initial(k)])):{}
  Object.assign(values,obj)
  if(index===7)values.p91=mix[91]
  let desc=()=>Object.entries(values).filter(([k,v])=>v!==get(k)).map(([k,v])=>{
   let row=groups[index][4].find(r=>r[0]===k)
   if(!row)return k+' '+v
   return row[1]+' '+(Array.isArray(row[2])?row[2][v]:v+row[5])
  }).filter(Boolean).join(' · ')||ui("Bu değerler zaten açık.","These values are already active.")
  let b=button(name,()=>{
   let before=layerValues(index)
   if(reset)neutral(index)
   for(let [k,v] of Object.entries(values))set(k,k==='p91'?before.p91:v)
   modify(true)
  })
  b.onmouseenter=b.onfocus=()=>{tip.textContent=desc();b.title=tip.textContent}
  box.append(b)
 }
 tip.textContent=ui("Üzerine gelince değişecek değerleri görürsün.","Hover to preview changes.")
 box.append(tip)
}
function explainHit(e){
 const o=e.odds
 if(!o)return describeHit(e)
 if(o.pin)return describeHit(e)+'\n'+(o.here?ui('Yalnız burada','Here only'):ui('Kelime kuralı','Word rule')+' · '+o.chance+'%')
 const pct=p=>(100*p).toFixed(1)+'%'
 const z=o.unknown?ui('sözlük dışı','unlisted'):o.zipf?.toFixed(2)??'—'
 return [describeHit(e),ui('Kelime · aday olma ','Word · eligible ')+pct(o.word)+' → '+pct(o.wordAdjusted)+ui(' (elemeden önce)',' (before filters)'),
  '/'+o.pair[1]+'/ · '+ui('temel ','base ')+pct(o.base)+ui(' → nadirlikle ',' → adjusted ')+pct(o.adjusted)+ui(' · çekiliş ',' · draw ')+pct(o.roll),
  'Zipf '+z+' · '+ui('etki ','influence ')+o.bias+'% · '+ui('teyp ','tape ')+o.tape+'%'].join('\n')
}
function describeHit(e){
 return e.label+' /'+e.pair+'/ · '+(e.tape?ui("teyp","tape"):ui("hece","syllable"))+' · '+e.count+' × '+Math.round(e.len*1000)+' ms'
}
function report(){
 $('ear').hidden=!loaded
 if(!loaded)return
 let T=loaded.tr,F=T.f,b=T.target||T.base,centers=T.groups||[],offset=0,rows=[]
 let ph=loaded.m[0][11].phonemes
 for(let i=0;i<T.ticks.length;i++){
  let dur=T.ticks[i],c=ph[i-1]||''
  if(dur!==T.raw[i])rows.push({at:offset/40,len:dur/40,from:T.raw[i]*25,to:dur*25,delta:(dur-T.raw[i])*25,c})
  offset+=dur
 }
 let diffs=F.map((v,i)=>v>55&&b[i]>55?Math.abs(12*Math.log2(v/b[i])):0)
 let drops=centers.map(([l,h,z],i)=>({at:l/80,from:centers[i-1]?.[2]||z,to:z})).sort((a,b)=>Math.log(a.to/a.from)-Math.log(b.to/b.from))
 let fall=selection?drops.find(d=>d.at>=selection[0]&&d.at<=selection[1]):drops[0],jump=fall&&fall.from>fall.to+.5
 let note='',focus=null
 if(tab===0){
  note=centers.length+ui(" merkez"," centre")+(jump?(selection?ui(" · seçimde "," · selection "):ui(" · en büyük iniş "," · largest drop "))+Math.round(fall.from)+' → '+Math.round(fall.to)+' Hz':'')
  if(jump)focus=fall.at
  const high=F.reduce((z,v,i)=>v>z.v&&(!selection||(i/80>=selection[0]&&i/80<=selection[1]))?{i,v}:z,{v:0,i:0})
  if(high.v){
   let before=T.preLimit?.reduce((z,v,i)=>v>z.v&&(!selection||(i/80>=selection[0]&&i/80<=selection[1]))?{i,v}:z,{v:0,i:0})
   note=ui('Tepe ','Peak ')+(before?Math.round(before.v)+' → ':'')+Math.round(high.v)+' Hz · '+note
   if(before)focus=before.i/80
  }
 }
 if(tab===1){
  let valid=0,changed=0,max=-1,index=-1,low=Infinity,high=0
  for(let i=0;i<F.length;i++){
   if(!(F[i]>55&&b[i]>55)||selection&&(i/80<selection[0]||i/80>=selection[1]))continue
   valid++;low=Math.min(low,b[i]);high=Math.max(high,b[i])
   if(diffs[i]>=.5)changed++
   if(diffs[i]>max){index=i;max=diffs[i]}
  }
  let region=selection?ui("Seçim","Selection"):ui("Pasaj","Passage")
  note=!valid?ui("Bu aralıkta ölçülebilen perde yok.","No measurable pitch in this range."):max<.01?ui("Perde hedefle aynı.","Pitch matches the target."):region+ui(" · en büyük fark "," · largest difference ")+max.toFixed(2)+ui(" yarım ses"," semitones")
  if(max>=.01)focus=index/80
  let info=$('motionInfo')
  const flat=!muted.has(0)&&!cfg.span&&!cfg.drift&&(!cfg.follow||!cfg.scope)
  const hint=flat?ui("Her parça tek notada. Perde’de doğal tonlamayı artır veya kelimeye göre merkez seç.","One note per segment. Choose local centres under Pitch to create transitions."):
   high-low<.1?ui("Hedef burada sabit. İki farklı tonun birleştiği yeri dinle.","The target is flat here. Compare two different notes."):
   cfg.carry&&cfg.inertia?ui("Bu aralıkta geçiş değişmedi. Farklı bir kelime sınırını dene.","No change in this transition. Try another range."):
   ui("Geçiş süresini ve önceki tonu birlikte artırmayı dene.","Raise transition time and carry to hear a difference.")
  info.textContent=mode==='a'?ui("Hareketi duymak için tasarımına dön.","Switch to My version for motion."):muted.has(1)?ui("Hareket kapalı. Ayarların saklı.","Motion is off. Settings are retained."):!valid?note:max<.01?region+ui(" · perde değişmedi. "," · pitch unchanged. ")+hint:region+ui(" · en az yarım ses değişen bölüm %"," · portion shifted by at least a semitone ")+(100*changed/valid).toFixed(1).replace('.',',')+ui(" · en büyük fark "," · largest difference ")+max.toFixed(2).replace('.',',')+ui(" yarım ses."," semitones.")
  info.classList.toggle('changed',changed>0&&mode==='b'&&!muted.has(1))
 }
 if(tab===3){
  // These are raw-model vs final clock times, including the speed control.
  const [first]=timingEdits(rows)
  note=ui('Modelin süreleri korunuyor.','Model timing unchanged.')
  if(first){
   let label=timingLabel(first)
   note=(/[.,:;!?]/.test(first.c)?ui('Durak','Pause'):ui('Ünlü','Vowel'))+' · '+label+' · model '+first.from+ui(" → son plan "," → final ")+first.to+' ms'
   focus=first.at
  }
 }
 if(tab===3&&!muted.has(3)){
  const count=loaded.tr.vowels?.filter(e=>e[2]!=='vowel').length||0
  if(count)note+=ui(' · bağlama göre ',' · contextual vowels ')+count
 }
 if(tab===4)note=$('voice').value+ui(' ritmi · ',' rhythm · ')+mixLabel(cfg.weights)
 if(tab===5||tab===6)note=settings()[11]===0?ui("Makine payı sıfır. Bu kanal kapalı.","Machine mix is zero. This channel is silent."):cfg.breath===100?ui("Hava kaynağı açık · perde hedefi taşıyıcıya uygulanmaz.","Air source active · pitch target retained"):ui('Makine kanalını %'+settings()[11]+' oranında duyuyorsun.','Machine mix · '+settings()[11]+'%')
 if(tab===5&&T.vowelTail)note+=' · '+ui('Ünlü → kuyruk ','Core → tail ')+T.vowelTail[1]+' → '+T.vowelTail[2]+' ms'
 if(tab===7){
  let hit=events.find(e=>e.at>=pos+.05)||events[0]
  if(hit){note=describeHit(hit);focus=hit.at}
  else if(!stutterActive())note=ui('Tekrar kapalı. Bir tekrar türü seç.', 'Repeats are off. Choose a repeat type.')
  else if(cfg.wordStutters?.length&&!loaded.eligiblePairs)note=ui('Bu pasajda kelime kuralı tetiklenmedi.','No word rule fired on this passage.')
  else if(!loaded.eligiblePairs)note=ui('Uygun ses çifti yok. Aday sesler altındaki ? düğmesiyle örnek dinle.', 'No matching sounds. Try a ? example under Candidate sounds.')
  else if(rejected.length||gapRejects.length)note=ui('Adaylar elendi. Aralığı ve ünlü ayarlarını kontrol et.', 'Candidates were skipped. Check the minimum gap and vowel settings.')
  else note=ui('Bu yorumda tekrar çıkmadı. Yeni yorum ile tekrar dene.', 'No repeat this time. Try New take.')
 }
 if(tab===8)note=ui("Dinleme hızı WAV’a yansımaz.","Playback speed does not affect WAV.")
 if(tab===0&&cfg.scope===5)note=(T.steps||[]).length+' / '+(T.eligible??0)+ui(" uygun kelimede basamak · "," eligible words stepped · ")+note
 if(tab===6&&settings()[11])note=ui("Zarf %","Envelope %")+cfg.env+ui(" · model ayrıntısı %"," · model detail %")+cfg.bypass+ui(" · makine payı %"," · machine mix %")+settings()[11]
 if(tab===7&&events.length){
  const total=events.reduce((sum,e)=>sum+e.count*(e.len*1000+e.gap),0)
  note=events.length+ui(' takılma · yaklaşık +',events.length===1?' repeat · approx. +':' repeats · approx. +')+Math.round(total)+' ms'
 }
 if(tab===3&&!rows.length)note=ui("Modelin ünlü süreleri korunuyor.","Model vowel timing retained.")
 if(tab===1)note=$('motionInfo').textContent
 if(tab===5&&!settings()[11]&&events.length&&settings()[41]&&settings()[56]===1)note=ui("Ana karışımda makine yok. Takılma katmanında kuru tekrarlar makine kanalından geliyor.","Machine channel muted in the main mix. Dry repeats use the machine channel.")
 if(tab===8)note=ui("Canlı çıkış · dinleme hızı WAV’a yansımaz.","Live output · playback speed does not affect WAV.")
 $('report').textContent=mode==='a'?referenceName()+ui(' dinleniyor. Ayarlar tasarımını değiştirir.',' selected. Controls edit your version.'):muted.has(tab)?(tab===5&&settings()[41]&&settings()[56]===1&&events.length?note:groups[tab][0]+ui(" dinlemede kapalı. Değerler korunuyor."," muted. Settings are retained.")):note
 $('motionInfo').hidden=true
 $('ear').hidden=focus===null||muted.has(tab)||mode==='a'
 $('ear').textContent=tab===1?ui("En büyük farkı dinle","Hear biggest change"):tab===7?ui("Tekrarı dinle","Hear repeat"):tab===0?(T.preLimit?ui('Tepeyi dinle','Hear peak'):ui('İnişi dinle','Hear drop')):ui("Farkı dinle","Hear difference")
 $('ear').onclick=()=>{
  if(focus===null||!loaded)return
  let a=Math.max(0,focus-.5),b=Math.min(loaded.x.duration,focus+.78)
  if(tab===1&&selection){a=Math.max(a,selection[0]);b=Math.min(b,selection[1])}
  selection=[a,b];syncFlow();seek(a);play()
 }
 $('transfer').hidden=tab!==1
 loaded.edits=rows
 detailStatus()
 $('modelLabel').textContent=tab===1?ui("Hareket öncesi","Before motion"):ui("Modelin tonu","Model pitch")
 $('interval').textContent=selection?(selection[1]-selection[0]).toFixed(2)+ui(" sn seçili"," s selected"):''
 $('loopInfo').textContent=events.length?'↻ '+events.length+ui(' nokta',events.length===1?' hit':' hits'):''
 rev++
}
function error(msg){$('err').textContent=msg;$('runstate').textContent=ui("Üretilemedi","Render failed");$('runstate').className='wait'}
function request(ms){
 discardNext();clearTimeout(timer);let token=++job;pending=null
 if(!passages.length)return
 $('ear').disabled=true;$('wav').disabled=true;$('signal').disabled=$('spectrum').disabled=true
 $('err').textContent='';$('runstate').className='wait';$('runstate').textContent=loaded?ui("Eski ses · üretiliyor","Previous audio · rendering"):ui("Ses hazırlanıyor…","Rendering audio…")
 timer=setTimeout(()=>{pending={token,part,req:payload()};drain()},ms)
}
async function drain(){
 if(rendering||!pending)return
 rendering=true
 try{
 while(pending){
  let {token,part:id,req}=pending;pending=null
  const slow=setTimeout(()=>{
   if(token===job&&!loaded)$('runstate').textContent=ui('Yanıt bekleniyor · ilk açılış birkaç saniye sürebilir','Waiting for audio · first load can take several seconds')
  },1100)
  let result
  try{result=await obtain(req,id,()=>token!==job)}
  finally{clearTimeout(slow)}
  const {r,memo}=result
  if(token!==job)continue
  await init;install(r)
  if(playOnDirection){playOnDirection=false;play()}
  $('ear').disabled=false;$('wav').disabled=false
  $('runstate').className='';$('runstate').textContent=listeningTo()+' · '+(memo?ui("önbellek","cache"):r.m[0][11].render+' ms')
 }
 }catch(ex){if(!pending){playOnDirection=false;if(!loaded)pause();error(ex.message)}}
 finally{rendering=false;if(pending)drain()}
}
async function fetchData(req,storage,url){
 try{
 let res=await fetch('/take',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req)})
 if(!res.ok)throw Error(res.status===422?renderMessage(await res.text()):ui("Üretim bağlantısı · ","Render connection · ")+res.status)
 if(storage)try{await storage.put(url,res.clone());let keys=await storage.keys();if(keys.length>56)await storage.delete(keys[0])}catch{}
 return res
 }catch(e){e.sent=true;throw e}
}

const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+Math.floor(t*10)%10
function showPlot(){
 let w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio
 if(!w)return
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
 }
 g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h)
 if(!loaded)return
 let {x,tr:T}=loaded,ev=T.event,d=x.duration,span=d/zoom
 if(playing&&follow&&!drag&&zoom>1&&performance.now()>zoomHold){
  let inside=selection&&selection[0]>=left&&selection[1]<=left+span
  if(!inside){
   let anchor=pos-span*.46
   if(pos<left||pos>left+span)left=anchor
   else if(anchor>left)left+=(anchor-left)*.24
  }
 }
 left=limit(left,0,d-span)
 let X=t=>w*(t-left)/span
 $('zlabel').textContent=+(zoom.toFixed(1))+'×'
 $('zoomOut').disabled=zoom<=1;$('zoomIn').disabled=zoom>=maxZoom()
 $('pan').disabled=zoom<=1;$('pan').value=zoom>1?Math.round(left/(d-span)*1000):0
 paintRange($('pan'))
 $('follow').classList.toggle('on',follow);$('follow').setAttribute('aria-pressed',String(follow))
 $('view').textContent=clock(left)+' – '+clock(left+span)
 if($('analysisPanel').hidden){
  compactWave(g,x,w,h,X,span)
  $('time').textContent=clock(pos)+' / '+clock(d)
  return
 }
 let high=Math.max(350,Math.ceil(Math.max(...T.base,...T.f,...T.osc)/50)*50)
 let levels=lines.has('level'),waveOn=lines.has('wave')
 let floor=1-(levels ? .18 : 0)-(waveOn ? .23 : 0)
 let Y=v=>8+(high-v)/(high-40)*(h*floor-13)
 let dt=[.02,.05,.1,.25,.5,1,2,5,10].find(t=>t*w/span>78)||10
 g.font='10px monospace'
 for(let t=Math.ceil(left/dt)*dt;t<left+span;t+=dt){
  let x=X(t)
  g.fillStyle='#92a6c415';g.fillRect(x,0,1,h)

 }
 function band(a,b,c){g.fillStyle=c;g.fillRect(X(a),0,w*(b-a)/span,h)}
 let region=drag&&drag.from!==drag.to?[drag.from,drag.to]:selection
 if(region)band(...region,'#78ccb826')
 if(lines.has('marks')){
 if(ev.mode){
  band(ev.start/1000,ev.end/1000,'#ae83ff36')
  for(let i=X(ev.end/1000);i<X(ev.stop/1000);i+=6){g.fillStyle='#c9afff3f';g.fillRect(i,0,2,h)}
  if(ev.ghost)band(ev.ghost[0]/1000,ev.ghost[1]/1000,'#7affe435')
 }
 for(let ms of T.joins||[]){g.fillStyle='#bcc7d05c';g.fillRect(X(ms/1000),0,1,h)}
 for(let [a,b] of T.cuts||[]){
  let l=X(a/1000);g.fillStyle='#7dd4bb70';g.fillRect(l,h*.72,1,h*.28)
  g.fillStyle='#7dd4bb0c';g.fillRect(l,h*.72,X(b/1000)-l,h*.28)
 }
 let used=-30
 g.font='10px monospace'
 if(tab<=1)for(let [l,r,v] of T.groups||[]){
  let a=X(l/80),b=X(r/80),y=Y(v)
  if(b<0||a>w)continue
  g.fillStyle='#ffe2c022';g.fillRect(a,0,1,h*.62)
  if(zoom>=1.35||b-a>78){
   g.fillStyle='#ffc59266';g.fillRect(a,y,b-a,1)
   if(a>used&&b-a>37){g.fillStyle='#edbf94';g.fillText(Math.round(v)+'',a+5,12);used=a+31}
  }
 }
 if(tab===0)for(let [a,b] of T.steps||[]){
  if(X(b/80)<0||X(b/80)>w)continue
  let x=X(b/80)
  g.fillStyle='#ffae77';g.fillRect(x-1,0,2,6)
  g.fillStyle='#ffae7738';g.fillRect(x,6,1,h*.52)
 }
 if(tab===3)for(let ed of loaded.edits||[]){
  if(!/[.,:;!?aeiouɑæɐəɚɛɜɪɔʊʌɒAIQOWYᵊ]/.test(ed.c))continue
  band(ed.at,ed.at+ed.len,ed.delta>0?'#a1eac521':'#e695fc24')
 }
 for(let a of events){
  let xx=X(a.at)
  g.fillStyle='#ff99a8';g.fillRect(xx,h*.58,2,h*.42)
  g.fillStyle='#f992a65a';g.fillRect(xx,h*.77,Math.max(2,w*a.len/span),h*.2);g.fillStyle='#ff9fb6'
  if(xx>=0&&xx<w-45)g.fillText('↻ '+a.pair,xx+3,h*.59)
 }
 }
 g.font='10px monospace'
 for(let j=100;j<=high;j+=100){
  let y=Y(j);g.fillStyle='#ffffff10';g.fillRect(0,y,w,1);g.fillStyle='#808995';g.fillText(j,4,y-2)
 }
 let tt=0,marks=new Map(lines.has('marks')?T.breaks:[])
 for(let [i,len] of T.ticks.entries()){
  if(marks.has(i)){
   let a=X(tt*.025);g.fillStyle='#efc98d38';g.fillRect(a,0,1,h)
   if(marks.get(i)){g.fillStyle='#efc98d';g.fillText((marks.get(i)>0?'+':'')+marks.get(i)+' ms',a+3,h*.6)}
  }
  tt+=len
 }
 function plot(arr,scale,stroke,width,threshold=-Infinity){
  g.beginPath();g.strokeStyle=stroke;g.lineWidth=width
  let prev=false
  arr.forEach((v,i)=>{
   if(v>threshold){let x=X(i/80),y=scale(v);if(prev)g.lineTo(x,y);else g.moveTo(x,y)}
   prev=v>threshold
  })
  g.stroke()
 }
 if(lines.has('model'))plot(tab===1&&T.target?T.target:T.base,Y,'#8997aa',2,55)
 if(lines.has('design'))plot(T.f,Y,'#ffab70',1.9,55)
 if(lines.has('osc')&&settings()[11]){
  g.setLineDash([3,2]);plot(T.osc,Y,'#84dbc2',1.5,0);g.setLineDash([])
  for(const [l,r,hz] of T.release||[]){
   let a=X(l/80),b=X(r/80)
   if(b<0||a>w)continue
   g.fillStyle='#84dbc2'
   if(hz){
    g.setLineDash([1.8,2.4]);g.strokeStyle='#84dbc2';g.lineWidth=2
    g.beginPath();g.moveTo(a,Y(hz));g.lineTo(Math.max(a+2,b),Y(hz));g.stroke();g.setLineDash([])
   }else g.fillRect(a,h*floor-3,Math.max(b-a,1.5),2)
  }
 }
 let min=Math.min(...T.before),max=Math.max(...T.before)
 let N=v=>h*(floor+.15-.13*(v-min)/Math.max(.001,max-min))
 if(levels){plot(T.before,N,'#797188',1);plot(T.n,N,'#c1adff',1.3)}
 let latent=T.asr0&&(tab===3||tab===7&&[4,5].includes(ev.mode))
 $('rail').textContent=latent?ui("ASR · değişim","ASR · movement"):settings()[11]>50?ui("Dalga · makine","Wave · machine"):ui("Dalga · decoder","Wave · decoder")
 if(waveOn){
 if(latent){
  let max=Math.max(...T.asr0,.0001)
  for(let [arr,col] of [[T.asr0,'#54496b'],[T.asr,'#c8b7ff']]){
   g.fillStyle=col
   arr.forEach((v,i)=>g.fillRect(X(i/40),h*.98,w*.025/span*.86,-Math.min(1,v/max)*h*.18))
  }
 }else{
 let wave=x.getChannelData(settings()[11]>50?1:0),per=span*24000/w,off=Math.floor(left*24000)
 for(let i=0;i<w;i++){
  let peak=0
  for(let j=Math.floor(i*per);j<(i+1)*per;j+=4)peak=Math.max(peak,Math.abs(wave[j+off]||0))
  let size=Math.max(.5,Math.min(1,peak*2.2)*h*.096)
  g.fillStyle=i<X(pos)?'#f3a875':'#768392';g.fillRect(i,h*.885-size,1,2*size)
 }
 }
 }
 for(let t=Math.ceil(left/dt)*dt;t<left+span;t+=dt){
  let x=X(t),label=+t.toFixed(2)+'s'
  if(x<8||x>w-36)continue
  g.fillStyle='#0f1216db';g.fillRect(x+1,h-14,g.measureText(label).width+6,14)
  g.fillStyle='#b3bfcc';g.fillText(label,x+4,h-3)
 }
 g.fillStyle='#fff';g.fillRect(X(pos),0,1.35,h)
 $('time').textContent=clock(pos)+' / '+clock(d)
}
let prevFrame=''
function frame(){
 if(tab===5&&playing)showPitch()
 let key=[rev,zoom,left,follow,loaded?.part,tab,pos,selection,drag?.to,canvas.clientWidth,canvas.clientHeight,mode,mix[11]].join('|')
 if(key!==prevFrame){showPlot();paintTimeline();prevFrame=key}
 requestAnimationFrame(frame)
}
function maxZoom(){return loaded?Math.max(1,Math.min(40,loaded.x.duration/.28)):1}
function magnify(amount,ratio){
 if(!loaded)return
 let d=loaded.x.duration
 ratio=ratio??limit((pos-left)*zoom/d,0,1)
 let a=left+d*ratio/zoom
 zoom=limit(amount,1,maxZoom())
 left=limit(a-d*ratio/zoom,0,d-d/zoom)
 zoomHold=performance.now()+440
 if(zoom===1)follow=true
 rev++
}
$('zoomIn').onclick=()=>magnify(zoom*1.6)
$('zoomOut').onclick=()=>magnify(zoom/1.6)
$('zlabel').onclick=()=>{if(selection&&zoom===1){magnify(loaded.x.duration/(selection[1]-selection[0])/1.24);left=selection[0]-(selection[1]-selection[0])*.12}else magnify(1)}
$('follow').onclick=()=>{follow=!follow;if(follow&&loaded)left=pos-loaded.x.duration*.3/zoom}
$('pan').oninput=()=>{if(loaded){follow=false;left=$('pan').value/1000*loaded.x.duration*(1-1/zoom)}}
const ratio=e=>limit((e.clientX-canvas.getBoundingClientRect().left)/canvas.clientWidth,0,1)
const at=e=>left+ratio(e)*loaded.x.duration/zoom
canvas.addEventListener('wheel',e=>{
 if(!loaded||$('analysisPanel').hidden)return
 e.preventDefault()
 if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)){
  follow=false;left+=(e.deltaX||e.deltaY)*loaded.x.duration/zoom/canvas.clientWidth
 }else{
  magnify(zoom*Math.exp(-limit(e.deltaY*(e.deltaMode?14:1),-200,200)*.004),ratio(e))
  // A deliberate horizontal pan keeps follow off until the operator resumes it.
 }
},{passive:false})
canvas.onpointerdown=e=>{
 if(!loaded)return
 canvas.setPointerCapture(e.pointerId);drag={from:at(e),to:at(e),canvas:true}
}
canvas.onpointermove=e=>{
 if(!loaded)return
 if(drag?.canvas)drag.to=at(e)
 if($('analysisPanel').hidden)return
 let t=at(e),k=Math.round(t*80),T=loaded.tr,u=$('probe')

 let hz=x=>x?.[k]>(x===T.osc?0:55)?Math.round(x[k]):'–'
 let j=0,i=T.ticks.findIndex(v=>(j+=v)>t*40)
 let ph=loaded.m[0][11].phonemes[i-1]||' '
 let hit=lines.has('marks')&&events.find(h=>Math.abs(h.at-t)<=Math.max(.025,loaded.x.duration*.018/zoom));u.hidden=false;u.textContent=hit?explainHit(hit):clock(t)+'  '+symbol(ph)+'  '+(T.raw[i]!==T.ticks[i]?T.raw[i]*25+'→':'')+(T.ticks[i]||0)*25+' ms　'+hz(tab===1?T.target:T.base)+' → '+hz(T.f)+(settings()[11]?' → '+hz(T.osc):'')+' Hz'
 let tail=releaseLabel(T,Math.floor(t*80))
 if(tail&&!hit)u.textContent=clock(t)+'　'+tail
 u.style.left=limit(ratio(e)*canvas.clientWidth+10,5,canvas.clientWidth-u.offsetWidth-5)+'px'
}
canvas.onpointerleave=()=>{$('probe').hidden=true}
canvas.onpointercancel=()=>{if(drag?.canvas)drag=null}
canvas.onpointerup=e=>{
 if(!drag?.canvas||!loaded)return
 let [a,b]=[drag.from,at(e)].sort((a,b)=>a-b);drag=null
 if(b-a>=.055)commitLoop(a,b)
 else{seek(a);if(!playing)play()}
}
canvas.ondblclick=()=>{selection=null;syncFlow()}
$('play').onclick=()=>playing?pause():play()

$('legacy').onclick=()=>{cfg.mode=0;modify(true)}
$('back').onclick=()=>seek(selection?.[0]||0)
function syncFlow(){
 loop=!!selection||flow==='repeat';waitEnd=false
 discardNext();sendMix();persist();summary()
}
$('loop').onclick=()=>{selection=null;syncFlow()}
$('speed').onchange=()=>{speed=+$('speed').value;work?.port.postMessage({speed});persist()}
document.addEventListener('keydown',e=>{
 if(e.code==='Space'&&!e.target.closest('#flow')&&!document.querySelector('dialog[open]')&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();if(!e.repeat)$('play').click()}
})
for(let id of ['a','b'])$(id).onclick=()=>{
 compare(id)
}
// Only operations outside the per-character edit history get a separate recovery action.
function undoable(label,action){
 let b=$('undo')
 b.hidden=false;b.textContent=label+ui(" · geri al"," · undo")
 b.onclick=()=>{b.hidden=true;action()}
}
// Store only the keys this layer owns. A character stores a copy of
// its current values, so editing a layer never retunes an existing voice.
const layerKey=i=>(isTR()?'meltLayerTR28.':'meltLayer22.')+i
function layerBank(i){
 let rows=JSON.parse(localStorage.getItem(layerKey(i))||'[]')
 for(let row of rows){
  if(i===4&&!row.value.weights){
   let voice=$('voice').value
   row.value={...row.value,weights:MeltLayers.weightsOf(row.value,voice),voice}
  }
  if(i===4)row.value={...row.value,weights:MeltSpeech.weights(row.value,row.value.voice,speechKey),trShift:row.value.trShift??0,trRhythm:row.value.trRhythm??0,trDecoder:row.value.trDecoder??0,voice:row.value.voice}
  if(i===0){delete row.value.trimTail;row.value.limitPitch??=0;row.value.pitchCeiling??=230;for(let k of keyset(0))if(k.startsWith('question'))row.value[k]??=initial(k)}
  if(i===3)for(const k of MeltLayers.articulationRanges){row.value[k]??=0;row.value[k+'Max']??=row.value[k]}
  if(i===3||i===0){
   const prior=row.value
   row.value=Object.fromEntries(keyset(i).map(k=>[k,prior[k]??initial(k)]))
   for(const k of extraKeys(i))if(prior[k]!=null)row.value[k]=prior[k]
   if(i===3)for(const k of MeltLayers.legacyTiming)if(prior[k])row.value[k]=prior[k]
  }
  if(i===7)row.value.p91??=0
  if(i===5)row.value=Object.fromEntries(keyset(5).map(k=>[k,row.value[k]??initial(k)]))
 }
 return rows
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
let chosen={},namingLayer=null
function extraKeys(i){return ({0:['pitchEnd'],3:['wordTime','phoneClock'],4:['rhythmPrint','rhythmAmount','identityEnd'],7:['wordStutters'],8:['levelEnd']})[i]||[]}
function layerValues(i,s){
 let src=s?unpack(s):{cfg,mix}
 let v=Object.fromEntries(keyset(i).map(k=>[k,codec.test(k)?src.mix[+k.slice(1)]:src.cfg[k]]))
 for(const k of extraKeys(i))if(src.cfg[k]!=null)v[k]=src.cfg[k]
 if(i===3)for(const k of MeltLayers.legacyTiming)if(src.cfg[k])v[k]=src.cfg[k]
 if(i===8&&src.cfg.acoustics)v.acoustics=src.cfg.acoustics
 if(i===4&&src.cfg.voicePrint)Object.assign(v,{voicePrint:src.cfg.voicePrint,identity:src.cfg.identity})
 if(i===4){v.voice=s?s.voice||voices[0]:$('voice').value;v.weights=src.cfg.weights.slice()}
 if(i===7)Object.assign(v,{seed:s?s.seed??4:seed,phones:[...(s?s.phones||[]:phones)],restricted:s?s.restricted||0:restricted,mode:src.cfg.mode})
 return v
}
function putLayer(i,v){
 for(const k of extraKeys(i)){delete cfg[k];if(v[k]!=null)cfg[k]=v[k]}
 if(i===4){
  delete cfg.voicePrint;delete cfg.identity
  if(v.voicePrint)Object.assign(cfg,{voicePrint:v.voicePrint,identity:v.identity??100})
 }
 if(i===8){delete cfg.acoustics;if(v.acoustics)cfg.acoustics=v.acoustics}
 if(i===3)for(const k of MeltLayers.legacyTiming){
  if(v[k])cfg[k]=v[k];else delete cfg[k]
 }
 if(i===4){
  if(voices.includes(v.voice))$('voice').value=v.voice
  cfg.weights=MeltSpeech.weights(v,$('voice').value,speechKey)
  for(let k of ['trShift','trRhythm','trDecoder'])cfg[k]=v[k]??0
  return
 }
 for(let k of keyset(i)){
  if(!Object.hasOwn(v,k))continue
  if(codec.test(k))set(k,v[k])
  else cfg[k]=v[k]
 }
 if(i===7){
  seed=v.seed;phones=[...v.phones];restricted=v.restricted;cfg.mode=v.mode
  $('legacy').textContent=cfg.mode?ui("Eski deney açık · ","Legacy experiment active · ")+modes[cfg.mode]+ui(" · kapat"," \u00b7 close"):''
 }
}
function syncLayer(){
 let box=$('layerPick'),bank=layerOptions(tab),names=bank.map(e=>e.name),stamp=JSON.stringify([en,speechKey,tab,...names])
 let value=layerValues(tab),item=bank.find(e=>e.name===chosen[tab])
 if(!item){
  item=bank.find(e=>same(e.value,value))
  if(item)chosen[tab]=item.name
 }
 let changed=item&&!same(value,item.value)
 if(box.dataset.stamp!==stamp){
  box.replaceChildren(new Option(groups[tab][0]+ui(" kayıtları"," presets"),''),...names.map(name=>new Option(name,name)))
  box.firstChild.disabled=true;box.disabled=!names.length;box.dataset.stamp=stamp
  box.setAttribute('aria-label',groups[tab][0]+ui(" kayıtları"," presets"))
 }
 box.value=item?.name||''
 box.title=item?item.name+(changed?ui(" · değişti"," · edited"):''):ui("Yalnız bu katmanın ayarlarını yükler","Load only this layer’s settings")
 box.hidden=tab===3
 if(tab===3){
  const label=$('recipeLabel')
  label.textContent=($('choices').hidden?'▸ ':'▾ ')+ui('Hazır ayarlar','Presets')+(item?' · '+item.name+(changed?' *':''):'')
  for(const b of $('choices').querySelectorAll('[data-preset]')){
   b.setAttribute('aria-pressed',String(!changed&&b.dataset.preset===item?.name))
  }
 }
 $('layerUpdate').hidden=tab===3||!changed;$('layerRevert').hidden=!changed
 $('layerNew').textContent=ui('Önayarı kaydet','Save preset')
 $('layerUpdate').title=item?'“'+item.name+ui("” üzerine yaz","” · overwrite"):''
 $('layerNew').title=ui("Sadece ","Save only ")+groups[tab][0]+ui(" değerlerini sakla. Dinleme anahtarları kayda dahil olmaz."," values. Playback state is excluded.")
}
function refreshLayer(){

 panel();audition()
}
function loadLayer(name){
 let i=tab,item=layerOptions(i).find(e=>e.name===name)
 if(!item){syncLayer();return}
 let prior=layerValues(i)
 chosen[i]=name
 if(same(prior,item.value)){syncLayer();persist();return}
 putLayer(i,item.value);refreshLayer()
}
function refreshPresets(){
 if(tab===3)renderRecipes([])
 syncLayer()
}
function saveLayer(i,name,update){
 if(i===3&&(update||layerOptions(i).some(r=>r.name===name))){
  $('warning').textContent=ui('Başka bir ad seç. Şablonlar korunur.','Choose a new name. Presets are kept.')
  return
 }
 let bank=layerBank(i),pos=bank.findIndex(e=>e.name===name)
 if(!update&&pos>=0){$('warning').textContent=ui("Bu katmanda aynı ad var. Başka bir ad seç.","Name already used in this layer. Choose another.");return}
 if(update&&pos<0){syncLayer();return}
 let before=bank[pos],record={name,value:layerValues(i)},previous=chosen[i]
 if(update)bank[pos]=record;else bank.push(record)
 try{localStorage.setItem(layerKey(i),JSON.stringify(bank))}catch(e){
  if($('savebox').open)$('warning').textContent=ui("Kayıt yazılamadı. ","Save failed. ")+e.message
  else error(ui("Kayıt yazılamadı · ","Save failed · ")+e.message)
  return
 }
 chosen[i]=name;$('savebox').close();refreshPresets();persist()
 undoable(groups[i][0]+(update?ui(" güncellendi"," updated"):ui(" kaydedildi"," saved")),()=>{
  let db=layerBank(i),j=db.findIndex(e=>e.name===name)
  if(!same(db[j],record)){error(ui("Başka bir sekmede değişmiş. Yeni kayıt korundu.","Changed in another tab. Reload before saving."));return}
  if(update)db[j]=before;else db.splice(j,1)
  localStorage.setItem(layerKey(i),JSON.stringify(db))
  chosen[i]=previous;refreshPresets();persist()
 })
}
$('layerPick').onchange=e=>loadLayer(e.target.value)
$('layerNew').onclick=()=>rename(tab)
$('layerUpdate').onclick=()=>saveLayer(tab,$('layerPick').value,true)
$('layerRevert').onclick=()=>loadLayer($('layerPick').value)
window.addEventListener('storage',e=>{if(e.key===layerKey(tab))refreshPresets()})
function restoreSaved(layer){
 let saved=savedDesign()
 if(!saved)return
 mode='b'
 if(layer==null)apply({...saved,current,draftName,publishedId})
 else{
  if(layer===4&&MeltSpeech.mode(saved)!==speechKey)displayModel(MeltSpeech.mode(saved))
  putLayer(layer,layerValues(layer,saved))
  if(saved.muted?.includes(layer))muted.add(layer);else muted.delete(layer)
  chosen[layer]=saved.chosen?.[layer]
  panel()
 }
 persist();request(0)
}
$('clear').onclick=()=>restoreSaved(tab)
$('reset').onclick=()=>restoreSaved(null)
$('voice').onchange=()=>{
 // The rhythm donor is independent of the timbre mix.
 modify(true)
}
$('profiles').onchange=()=>{
 if(restoreOffer){restoreOffer=null;$('fresh').hidden=true;sessionStorage.removeItem('meltUndo18');$('offer').hidden=true;offer=null}
 let id=$('profiles').value,profiles=JSON.parse(localStorage.land8||'{}')
 const published=$('profiles').selectedOptions[0]?.dataset.voice
 let prior=captureDraft()
 persist()
 otherDraft=null;mode='b';reference=null;muted.clear()
 if(published)apply(installedDraft(published))
 else if(id)apply({...pendingProfile('profile',id,profiles[id]),current:id})
 else if(reading?.id)apply({...pendingProfile('voice',reading.voice,reading.profile),draftName:reading.profile.name})
 else apply(pendingProfile('new','blank',{}))
 if(id==='Serona · Relay 01'&&profiles.Serona&&!$('reference').value)$('reference').value='Serona'
 if(prior.two)undoable(ui("Önceki taslak","Previous draft"),()=>showDraft(prior))
 persist();request(0)
}
function switchPart(i,delay=0){
 if(i<0||i>=passages.length)return
 playOnDirection=false
 part=i;readStatus();events=[];selection=drag=null;loop=flow==='repeat';pos=left=0;zoom=1;follow=true;waitEnd=false;loaded=null;work?.port.postMessage({running:false})
 $('pieces').value=String(part);$('prev').disabled=!part;$('next').disabled=part===passages.length-1
 $('phrase').textContent=passages[part].text;$('report').textContent='';$('time').textContent='…'
 summary();persist();request(delay)
}
$('pieces').onchange=()=>switchPart(+$('pieces').value)
$('pieces').onclick=e=>{if(e.target.tagName==='OPTION')$('scriptMenu').open=false}
$('pieces').onkeydown=e=>{if(e.key==='Enter')$('scriptMenu').open=false}
$('prev').onclick=()=>{let i=loaded?.first??part;switchPart(priorParts.get(i)??i-1)}
$('next').onclick=()=>switchPart(loaded?.after??part+1)
let renameFrom=null
$('renameProfile').onclick=()=>{if(current)rename(null,true)}
function rename(i=null,existing=false){
 namingLayer=i
 renameFrom=existing?{name:current,saved:JSON.parse(localStorage.land8||'{}')[current]}:null
 let character=i===null,prior=character?current:$('layerPick').value
 $('saveTitle').textContent=character?ui("Karakteri yeni adla kaydet","Save character as"):groups[i][0]+ui(" ayarlarını kaydet"," settings")
 $('warning').textContent='';$('name').value=prior?prior.slice(0,62)+' 2':''
 if(i===3){
  const names=new Set(layerOptions(i).map(r=>r.name))
  const stem=(prior||current||draftName||ui('Söyleyiş','Articulation')).replace(/ \d+$/,'').slice(0,57)
  let n=2,suggestion=stem
  while(names.has(suggestion))suggestion=stem+' '+n++
  $('name').value=suggestion
  $('saveTitle').textContent=ui('Söyleyişi farklı kaydet','Save articulation as')
 }
 let action=ui('Kaydet','Save')
 if(existing){
  action=ui('Adı değiştir','Rename')
  $('saveTitle').textContent=ui('Karakter adını değiştir','Rename character')
  $('name').value=current
  $('warning').textContent=ui('Sadece kayıt adı değişir. Taslaktaki ses ayarları korunur.','Only the saved name changes. Draft settings are preserved.')
 }else if(character&&!current&&draftName)$('name').value=publishedId?draftName.slice(0,62)+' 2':draftName
 $('saveform').querySelector('.primary').textContent=action
 $('savebox').showModal();$('name').select()
}
function moveProfile(from,to,expected){
 const db=JSON.parse(localStorage.land8||'{}')
 if(!Object.hasOwn(db,from)||!same(db[from],expected)||to in db)throw Error(ui('Kayıt değişmiş veya bu ad kullanılıyor.','Profile changed or name already used.'))
 const next=Object.fromEntries(Object.entries(db).map(([n,v])=>[n===from?to:n,v]))
 localStorage.land8=JSON.stringify(next)
 if($('reference').value===from)$('reference').selectedOptions[0].value=to
 discardDraft('profile',from)
 if(current===from)current=to
 if(otherDraft?.current===from)otherDraft.current=to
 list();summary();if(two)rememberControls({...snapshot(),chosen,pitchBefore04});persist()
}
function writeProfile(name){
 let profiles=JSON.parse(localStorage.land8||'{}')
 if(name===current&&current&&!Object.hasOwn(profiles,name)){error(ui('Adı değişmiş. Kopya oluştur.','Profile renamed. Use Save a copy.'));return}
 let previous=profiles[name],value=snapshot()
 profiles[name]=value
 try{localStorage.land8=JSON.stringify(profiles)}catch(e){error(ui("Kayıt yazılamadı · ","Save failed · ")+e.message);return}
 discardDraft('profile',name)
 if(current!==name)discardDraft(...draftSlot())
 publishedId='';current=name;draftName='';two=false;persist();list();summary();$('savebox').close()
 $('undo').hidden=true
 if(previous)undoable(ui("Üzerine yazıldı","Overwritten"),()=>{
  let db=JSON.parse(localStorage.land8||'{}')
  if(JSON.stringify(db[name])!==JSON.stringify(value)){error(ui("Kayıt başka yerde değişti. Yeni değerler korundu.","Profile changed elsewhere. Reload and try again."));return}
  db[name]=previous;localStorage.land8=JSON.stringify(db)
  summary();rememberControls({...snapshot(),chosen,pitchBefore04});persist()
 })
}
$('save').onclick=()=>publishedId?saveInstalledVoice(publishedId):current?writeProfile(current):rename()
$('copy').onclick=()=>rename()
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&!document.querySelector('dialog[open]')){
  e.preventDefault()
  if(!e.repeat)(e.shiftKey?rename():$('save').click())
 }
})
$('cancel').onclick=()=>$('savebox').close()
$('saveform').onsubmit=e=>{
 e.preventDefault()
 let name=$('name').value.trim(),profiles=JSON.parse(localStorage.land8||'{}')
 if(!name){$('warning').textContent=ui("Bir ad gir.","Enter a name.");return}
 if(namingLayer!==null){saveLayer(namingLayer,name,false);return}
 if(renameFrom&&name===renameFrom.name){$('savebox').close();return}
 if(name in profiles){$('warning').textContent=ui("Kullanılmayan bir ad seç.","Choose an unused name.");return}
 if(renameFrom){
  const old=renameFrom
  try{moveProfile(old.name,name,old.saved)}catch(e){$('warning').textContent=e.message;return}
  $('savebox').close()
  undoable(ui('Ad değişti','Renamed'),()=>{try{moveProfile(name,old.name,old.saved)}catch(e){error(e.message)}})
  return
 }
 writeProfile(name)
}
$('resNote').onclick=()=>chooseStage(6)
installControls()
$('vowel').onclick=()=>{pause();demo?.stop();$('aidState').textContent='';$('aid').showModal()}
$('close').onclick=()=>$('aid').close()
$('aid').onclose=stopVowels
Array.from($('vowels').querySelectorAll('button')).forEach((b,i)=>b.onclick=()=>soundVowel(b,i))

async function renderOutput(){
 if(!loaded||loaded.hash!==JSON.stringify(payload()))throw Error(ui("Önce yeni sesi bekle.","Wait for the new audio first."))
 let e=new Engine(24000),{x,m}=loaded,a=selection?.[0]||0,b=selection?.[1]||x.duration
 e.set({...params(),ev:m,left:x.getChannelData(0),right:x.getChannelData(1),point:a,running:true});e.once=true
 let parts=[],size=0
 while(e.running&&e.pos<b*24000){
  let v=new Float32Array(128);e.render([v])
  let count=128-limit(Math.floor(e.pos-b*24000),0,127)
  let p=Int16Array.from(v.subarray(0,count),s=>limit(s,-1,1)*32767)
  parts.push(p);size+=p.byteLength
  if(parts.length%1200===0)await new Promise(r=>setTimeout(r,1))
  if(size>32e6)throw Error(ui("WAV sınırını aştı","WAV size limit exceeded"))
 }
 let head=new ArrayBuffer(44),view=new DataView(head)
 function tag(k,s){for(let a of s)view.setUint8(k++,a.charCodeAt(0))}
 tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data')
 for(let [i,v] of [[4,36+size],[16,16],[24,24000],[28,48000],[40,size]])view.setUint32(i,v,true)
 for(let [i,v] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(i,v,true)
 return new Blob([head,...parts],{type:'audio/wav'})
}
$('wav').onclick=async()=>{
 $('wav').disabled=true
 const name=(mode==='a'?referenceName():current||draftName||$('voice').value).replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,50)
 const label=name+'-'+groupLabel()+'-'+(mode==='a'?'reference':'design')
 try{
  let link=node('a','');link.href=URL.createObjectURL(await renderOutput())
  link.download='MELT-'+label+'.wav';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }catch(ex){error(ex.message)}
 finally{$('wav').disabled=!loaded||loaded.hash!==JSON.stringify(payload())}
}
$('spectrum').onclick=async()=>{
 pause()
 const label=listeningTo()+'  /  '+groupLabel()+(selection?ui("  /  seçim","  /  selection"):'')
 await inspectOutput(renderOutput,label)
}
async function readOffer(){
 try{
  let o=await fetch('offer.json',{cache:'no-store'}).then(r=>r.json())
  if(isTR()||!o?.id||!o.set||!o.name||o.id===offer?.id)return
  if(restoreOffer){
   $('fresh').hidden=false;$('fresh').textContent=ui("Dene · ","Try · ")+o.name
   $('fresh').onclick=()=>startOffer(o)
   return
  }
  $('fresh').hidden=true
  offer=o;$('offer').hidden=false;$('offer').textContent=ui("Dene · ","Try · ")+offer.name
  $('offer').title=ui("Öneriyi ayrı dene. Önceki taslağa dönmek için tekrar bas. Kaydedilen profiller değişmez.","Preview separately. Press again to restore the draft. Saved profiles stay intact.")
 }catch{}
}
$('offer').onclick=()=>{
 if(!offer)return
 if(restoreOffer){
  let prev=restoreOffer;restoreOffer=null;tab=prev.tab;mode=prev.mode
  sessionStorage.removeItem('meltUndo18')
  rehydrate=prev;page=prev.page;flow=prev.flow;speed=prev.speed
  apply(prev);switchPart(prev.part)
  if(prev.parent){
   offer=prev.parent.offer;restoreOffer=prev.parent.prev
   sessionStorage.meltUndo18=JSON.stringify(prev.parent)
  }
  $('fresh').hidden=true
  $('offer').hidden=!restoreOffer;$('offer').textContent=ui("Deneme öncesine dön","Return to draft");if(!restoreOffer)offer=null
  readOffer();return
 }
 startOffer(offer)
}
function startOffer(next){
 let parent=restoreOffer?{offer,prev:restoreOffer}:null
 offer=next;$('fresh').hidden=true
 restoreOffer={...snapshot(),parent,current,draftName,publishedId,two,tab,mode,part,page,flow,speed,pos,zoom,left,follow,selection,chosen:{...chosen}}
 sessionStorage.meltUndo18=JSON.stringify({prev:restoreOffer,offer})
 $('undo').hidden=true

 if(voices.includes(offer.source))apply({voice:offer.source})
 for(let [key,v] of Object.entries(offer.set)){
  let row=groups.flatMap(g=>g[4]).find(r=>r[0]===key)
  if(!row||!Number.isFinite(v))continue
  let [,,min,max]=row
  if(Array.isArray(min))set(key,limit(Math.round(v),0,min.length-1))
  else set(key,limit(v,min,max))
 }
 if(groups[offer.stage])tab=offer.stage
 $('offer').textContent=ui("Deneme öncesine dön","Return to draft")
 let cue=offer.cue
 if(cue?.word&&passages[cue.part]){
  rehydrate=cue;mode='b';two=true;panel();switchPart(cue.part)
 }else if(cue&&Number.isInteger(cue.part)&&passages[cue.part]&&cue.selection?.length===2&&cue.selection.every(Number.isFinite)&&cue.selection[0]>=0&&cue.selection[1]>cue.selection[0]){
  rehydrate={...cue,zoom:limit(+cue.zoom||1,1,30),left:+cue.left||0,pos:cue.selection[0]}
  mode='b';two=true;panel();switchPart(cue.part)
 }else modify(true)
}
async function boot(){
 installWorkspace()
 $('voice').replaceChildren(...voices.map(s=>new Option(s,s)))
 init=setup();await MeltSpeech.init()
 english=MeltSpeech.library.en
 if(!MeltSpeech.library.tr.length){
  $('speechModel').replaceChildren($('speechModel').options[0])
  $('speechModel').disabled=true
 }
 if(Object.values(installed()).some(v=>v.engine==='glados')){
  $('speechModel').add(new Option('EN · GLaDOS VITS','glados'));$('speechModel').disabled=false
 }
 const profiles=JSON.parse(localStorage.land8||'{}')
 const defaultVoice=MeltSpeech.library.defaultVoice
 let query=new URLSearchParams(location.search)
 if(query.has('character17'))query.set('profile',query.get('character17'))
 let edition=profiles['Serona · Relay 01']?'Serona · Relay 01':null
 let handoff=query.get('from')==='studio'
 let s=JSON.parse((handoff?sessionStorage.labIn:sessionStorage.meltBench17)||'{}')
 if(edition&&query.has('relay')&&!handoff){
  const db=JSON.parse(localStorage.land8||'{}')
  s={...db[edition],current:edition,part:43,tab:7}
  history.replaceState(null,'','/')
 }
 if(handoff)history.replaceState(null,'','/')

 if(!handoff&&query.has('profile')){
  const name=query.get('profile'),db=JSON.parse(localStorage.land8||'{}')
  if(Object.hasOwn(db,name))s={...pendingProfile('profile',name,db[name]),current:name}
 }
 if(s.publishedId&&installed()[s.publishedId]){
  const draft=installedDraft(s.publishedId)
  if(!s.two||draft.two)s={...s,...draft,two:!!draft.two}
 }
 if(!localStorage.meltIsolate&&!MeltSpeech.library.personalText&&!localStorage.meltScriptEN){
  singlePassage=true;$('groupSpan').setAttribute('aria-pressed','true')
  $('groupSpan').title=ui('Pasajları birleştir','Group adjacent passages')
 }
 const fresh=!Object.keys(s).length&&!query.has('part')&&!localStorage.meltScriptEN&&!MeltSpeech.library.personalText
 if(!Object.keys(s).length&&installed()[defaultVoice])s=installedDraft(defaultVoice)
 if(!handoff&&query.has('voice')){
  let id=query.get('voice')
  if(id==='serona'&&!installed()[id])id=defaultVoice
  if(Object.hasOwn(installed(),id)){if(s.publishedId!==id||!s.two)s=installedDraft(id)}
  else error(ui('API sesi bulunamadı.','API voice not found.'))
 }
 if(query.has('part'))s.part=Math.trunc(Number(query.get('part')))||0
 if(s.language==='tr'&&!MeltSpeech.library.tr.length)s={}
 const token=query.get('read')
 let readError=''
 if(token){
  try{
   s=Inbox.draft(token,await Inbox.fetchItem(token),null)
  }catch(e){readError=e.message}
 }
 otherDraft=s.otherDraft||null
 if(fresh&&!reading&&s.language!=='tr'){
  s.part=0
 }
 tab=s.tab??(fresh&&s.engine!=='glados'?5:4);page=s.page||0;flow=reading?'next':preferredFlow();speed=s.speed||1;rehydrate=s;apply(s)
 if(current===edition&&Object.hasOwn(JSON.parse(localStorage.land8||'{}'),'Serona'))$('reference').value='Serona'
 await Readings.init(()=>{discardNext();request(0)})
 await init
 if(readError||query.get('read')===''){
  rehydrate=null
  changeWorkspace('design');$('readNow').click()
  if(readError)$('scriptHelp').textContent=readError
  $('readingBox').addEventListener('close',()=>{if(!reading&&!loaded&&!pending&&!timer)switchPart(Math.min(s.part||0,passages.length-1))},{once:true})
  history.replaceState(null,'','/')
 }else if(query.get('speech')==='tr'&&!isTR()&&MeltSpeech.library.tr.length){
  $('speechModel').value='tr';$('speechModel').onchange()
 }else switchPart(limit(s.section??s.part??0,0,passages.length-1))
 if(query.has('voice')||query.has('profile')||query.has('speech')||query.has('part'))history.replaceState(null,'','/')
 if(!reading&&!isTR()&&sessionStorage.meltUndo18&&!handoff){
  let u=JSON.parse(sessionStorage.meltUndo18);restoreOffer=u.prev;offer=u.offer
  $('offer').textContent=ui("Deneme öncesine dön","Return to draft");$('offer').hidden=false
 }else if(!reading)sessionStorage.removeItem('meltUndo18')
 if(query.has('offer'))readOffer()
 Inbox.init()
 requestAnimationFrame(frame)
 setInterval(async()=>{
  try{
   let html=await fetch('index.html',{cache:'no-store'}).then(r=>r.text()),build=html.match(/name="melt-build" content="([^"]+)"/)?.[1]
   if(build&&build!==document.querySelector('[name=melt-build]').content&&!drag&&!playing&&!reading&&!directionMap()?.size&&!document.querySelector('dialog[open], input:active,textarea:focus')){persist();location.reload()}
  }catch{}
 },12000)
}
boot().catch(e=>error(e.message))

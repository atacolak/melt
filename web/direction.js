'use strict'
// An edit belongs to one voice on one script in memory, just like a pinned
// syllable. Store only overrides, so unedited controls keep following the voice.
let playOnDirection=false
function directionMap(create=false){
 const slot=hereMarks(create)
 if(create)slot.regions??=new Map()
 return slot?.regions
}
function directionList(){
 if(mode!=='b'||reading||speechKey==='glados')return []
 return Array.from(directionMap()?.values()||[]).sort((a,b)=>a.start-b.start)
}
function directionSettings(edit){
 const d={...cfg},p=mix.slice(),off=new Set(muted)
 for(const [layer,on] of Object.entries(edit.on))on?off.delete(+layer):off.add(+layer)
 for(const [key,value] of Object.entries(edit.fields)){
  if(codec.test(key)){
   const i=+key.slice(1)
   p[i]=value
   if(p[70]&&i>=10&&i<=22)p[i+47]=value
  }else if(key==='solo'){
   d.weights=MeltLayers.solo(value)
   delete d.identity;delete d.identityEnd;delete d.voicePrint
  }
  else if(key!=='gain'&&key!=='fade')d[key]=value
 }
 const v=MeltLayers.effective(d,p,off)
 if(edit.on[7])v.values[86]=0
 return {...v,level:off.has(8)?[0,0]:[edit.fields.gain??0,edit.fields.fade??0]}
}
function directionPayload(){
 const edits=directionList()
 if(!edits.length)return {}
 return {directions:edits.map(edit=>({...edit,...directionSettings(edit)}))}
}
function refreshDirection(){
 const edits=directionList().filter(edit=>loaded?.m.some(w=>w[14]>=edit.start&&w[14]<=edit.end))
 const b=$('direct')
 b.hidden=mode!=='b'||!!reading||speechKey==='glados'||!loaded||(!selection&&!edits.length)
 b.textContent=selection?ui('Seçimi yönet','Direct selection'):ui('Yerel düzenleme','Local edits')+' · '+edits.length
 b.title=ui('Sadece bu metinde duyulur. Karakter değişmez.','Only on these words. The character stays unchanged.')
}
function openDirection(){
 if(!loaded||mode!=='b'||reading||speechKey==='glados'||loaded.hash!==JSON.stringify(payload()))return
 const box=$('directionDialog'),slot=directionMap(true),words=loaded.m
 const sel=selection&&words.filter(w=>w[2]>selection[0]*1000&&w[1]<selection[1]*1000)
 const edits=directionList().filter(e=>words.some(w=>w[14]>=e.start&&w[14]<=e.end))
 box.replaceChildren()
 const close=button(ui('Vazgeç','Cancel'),()=>box.close())
 const heading=node('div','','space'),title=node('h2',ui('Seçimi yönet','Direct selection'))
 title.id='directionTitle';heading.append(title,close);box.append(heading)
 const note=node('small',ui('Bu sekmedeki metne uygulanır. WAV’a girer. Karaktere kaydedilmez.','For this script in this tab. Included in WAV, excluded from the voice.'))
 box.append(note)
 const selected=sel?.length&&edits.filter(e=>e.end>=sel[0][14]&&e.start<=sel.at(-1)[14])
 const rangesHere=sel?.length?selected:edits
 function message(txt){box.append(node('p',txt));box.showModal()}
 if(!sel?.length||selected.length>1){
  if(!rangesHere?.length)return message(ui('En az bir kelime seç.','Select at least one word.'))
  if(sel)box.append(node('p',ui('Çakışan düzenlemelerden birini seç.','Choose one of the overlapping edits.')))
  for(const e of rangesHere)box.append(button(e.words.join(' '),()=>{
   const list=words.filter(w=>w[14]>=e.start&&w[14]<=e.end)
   box.close();commitLoop(list[0][1]/1000,list.at(-1)[2]/1000);openDirection()
  },'directionLink'))
  box.showModal();return
 }
 const before=selected[0],start=before?.start??sel[0][14],end=before?.end??sel.at(-1)[14]
 const rows=words.filter(w=>w[14]>=start&&w[14]<=end)
 const edit=before?structuredClone(before):{start,end,words:rows.map(w=>w[0]),anchors:rows.map(w=>w[14]),on:{},fields:{}}
 const caption=node('p',rows.map(w=>w[0]).join(' '),'directWords')
 box.append(caption)
 if(before&&(sel[0][14]!==start||sel.at(-1)[14]!==end))
  box.append(node('small',ui('Mevcut düzenlemenin tamamı seçildi.','Editing the whole existing range.')))
 const layer=node('select',''),toggle=node('input',''),label=node('label','','row')
 const head=node('div','','space'),body=node('div','','directFields'),bar=node('div','','space')
 const status=node('small','');status.setAttribute('role','status')
 layer.setAttribute('aria-label',ui('Yerel katman','Local layer'))
 const fields={
  4:['solo'],3:['rate','vClass','vowel','endVowel','wordTime','commaTime','sentenceTime','quietMs'],
  0:['scope','jump','follow','center','span','drift','pitchEnd','questionScope','questionLift','reset'],
  1:['carry','inertia','stairs','hyst','overshoot'],
  5:['p11','autoOsc','pull','partials','breath','oscRatio'],
  7:['p87','p49','p4','p84','p0','p1','p74','p75','p76','p83'],
  8:['gain','fade','p12','p13','p15','p18','p19','p20']
 }
 const extra={
  solo:['solo',ui('Tını','Timbre'),[ui('Mevcut karışım','Current blend'),...voices]],
  wordTime:['wordTime',ui('Sözcük arası','Word spacing'),50,800,100,'%'],
  pitchEnd:['pitchEnd',ui('Seçim sonu perde farkı','Pitch ramp end'),-12,12,0,' st'],
  gain:['gain',ui('Başlangıç düzeyi','Start gain'),-24,6,0,' dB','',.5],
  fade:['fade',ui('Bitiş düzeyi','End gain'),-24,6,0,' dB','',.5]
 }
 const value=k=>edit.fields[k]??(k==='solo'?-1:k==='gain'||k==='fade'?0:get(k))
 const active=i=>edit.on[i]??layerActive(i)
 const touched=i=>i in edit.on||fields[i].some(k=>k in edit.fields||k+'Max' in edit.fields||ranges[k]?.[0] in edit.fields)
 const initialLayer=mainStages.find(touched)??3
 for(const i of mainStages)layer.add(new Option(groups[i][0],i))
 layer.value=initialLayer;toggle.type='checkbox'
 label.append(toggle,node('span',ui('Bu aralıkta açık','On in range')))
 head.append(layer,label);box.append(head,body,status,bar)
 const changed=()=>Object.keys(edit.fields).length+Object.keys(edit.on).length
 const apply=button(ui('Uygula','Apply'),()=>save(changed()?edit:null),'primary')
 apply.id='directApply'
 function update(){
  for(const option of layer.options){
   const i=+option.value
   option.textContent=groups[i][0]+(touched(i)?' •':'')
  }
  apply.disabled=!changed()&&!before
  status.textContent=ui('Yalnızca seçili kelimeler · ','Selected words only · ')+edit.words.length
 }
 function draw(){
  body.replaceChildren()
  const i=+layer.value
  toggle.checked=active(i)
  if(!toggle.checked)body.append(node('p',ui('Bu katman seçimde kapalı.','This layer is off for these words.')))
  else for(const k of fields[i]){
   if(k==='jump'&&value('scope')!==5)continue
   if(k==='questionLift'&&!value('questionScope'))continue
   if(k==='oscRatio'&&!value('autoOsc'))continue
   const desc=extra[k]||groups[i][4].find(row=>row[0]===k)
   if(!desc)continue
   const pair=ranges[k]||((MeltLayers.articulationRanges.includes(k)||MeltLayers.timingRanges.includes(k))?vowelRange(k):null)
   const [,name,min,max,,unit,help,step]=desc
   const row=node('div','','directRow'),label=pair?.[1]||name
   row.append(node('span',label))
   const select=Array.isArray(min)
   const inputs=[]
   for(const [n,key] of (pair?[k,pair[0]]:[k]).entries()){
    const el=node(select?'select':'input','')
    el.dataset.edit=key
    el.setAttribute('aria-label',label+(pair?(n?ui(' üst',' high'):ui(' alt',' low')):''))
    if(select)min.forEach((name,j)=>el.add(new Option(name,j-(k==='solo'?1:0))))
    else{el.type='number';el.min=pair?.[2]??min;el.max=pair?.[3]??max;el.step=step||1;el.required=true}
    el.value=value(key);inputs.push(el)
    const store=(key,v)=>{
     const start=key==='solo'?-1:key==='gain'||key==='fade'?0:get(key)
     if(v===start)delete edit.fields[key];else edit.fields[key]=v
    }
    el.onchange=()=>{
     if(!el.checkValidity()){el.value=value(key);update();return}
     store(key,+el.value)
     if(pair&&value(k)>value(pair[0])){
      const other=inputs[1-n];other.value=el.value;store(other.dataset.edit,+el.value)
     }
     if(k==='scope'||k==='questionScope'||k==='autoOsc')draw();else update()
    }
    if(!select)el.oninput=()=>{apply.disabled=!el.checkValidity()}
    row.append(el)
   }
   if(!select)row.append(node('small',pair?.[4]||unit||''))
   row.title=pair?.[5]||(select?desc[4]:help)||''
   body.append(row)
  }
  update()
 }
 layer.onchange=draw
 toggle.onchange=()=>{
  const i=+layer.value
  if(toggle.checked===layerActive(i))delete edit.on[i];else edit.on[i]=toggle.checked
  if(i===7&&toggle.checked&&!repeatIndex.slice(1).some(j=>value('p'+j)>0)){
   for(const [key,v] of Object.entries(repeatDefaults()))if(v&&!(key in edit.fields))edit.fields[key]=v
  }
  draw()
 }
 function save(after){
  if(!before&&!after)return
  const placement={slot,anchor:start,before,after}
  setPlacement(placement,true)
  box.close()
  // Keep the rest of the take in context. Clear the audition loop for export.
  selection=null;loop=flow==='repeat';waitEnd=false
  pause();seek(Math.max(0,rows[0][1]/1000-.12))
  playOnDirection=true
  persist(placement);audition()
 }
 const remove=button(ui('Düzenlemeyi sil','Remove edit'),()=>save(null))
 remove.hidden=!before;remove.id='directRemove'
 const reset=button(ui('Katmanı sıfırla','Reset layer'),()=>{
  const i=+layer.value
  delete edit.on[i]
  for(const k of fields[i]){
   delete edit.fields[k];delete edit.fields[k+'Max']
   if(ranges[k])delete edit.fields[ranges[k][0]]
  }
  draw()
 })
 const actions=node('div','','row');actions.append(reset,apply)
 bar.append(remove,actions);draw();box.showModal()
}

// Both takes were synthesized with the entire original utterance. Copy only
// the chosen word spans. Clocks are 24 kHz PCM, 80 Hz pitch, 40 Hz durations.
function spliceDirections(base,regions){
 const chunks=[],zones=[]
 let next=0,count=0
 const edge=(src,i)=>i===0?0:i===src.m.length?src.x.length:Math.round(src.m[i][1]*24)
 function add(src,from,to,region){
  if(to<=from)return
  const a=edge(src,from),b=edge(src,to)
  const shift=(count-a)/24
  chunks.push({src,from,to,a,b,shift,region,offset:count})
  if(region)zones.push({from,to,lo:count,hi:count+b-a,p:region.values})
  count+=b-a
 }
 for(const item of regions){
  const {from,to,take}=item
  if(take.m.length!==base.m.length||take.m.some((w,i)=>w[0]!==base.m[i][0])||take.tr.ticks.length!==base.tr.ticks.length)
   throw Error(ui('Metin hizalanamadı.','Cannot align the two readings.'))
  add(base,next,from);add(take,from,to,item);next=to
 }
 add(base,next,base.m.length)
 const x=ctx.createBuffer(2,count,24000),m=[],tr={...base.tr}
 const series=['base','target','f','preLimit','osc','n','before','asr','asr0','raw','ticks']
 const marks={gaps:1,boundaryPitch:2,vowels:1,groups:2,steps:4,landings:2,questions:2,asides:2,release:2}
 for(const k of [...series,...Object.keys(marks)])tr[k]=[]
 let frame=0
 for(const {src,from,to,a,b,shift,region,offset} of chunks){
  for(let ch=0;ch<2;ch++){
   const buf=src.x.getChannelData(ch),dest=x.getChannelData(ch)
   dest.set(buf.subarray(a,b),offset)
   if(!region)continue
   const [gain,fade]=region.level,n=b-a
   if(gain||fade)for(let i=0;i<n;i++)dest[offset+i]*=10**((gain+(fade-gain)*i/n)/20)
   // Crossfade *inside* the altered region, never overwrite outside samples.
   const original=base.x.getChannelData(ch),w=Math.min(144,Math.floor(n/2))
   for(let k=0;k<w;k++){
    const u=k/w
    if(from)dest[offset+k]=original[edge(base,from)+k]*(1-u)+dest[offset+k]*u
    if(to<base.m.length)dest[offset+n-1-k]=original[edge(base,to)-1-k]*(1-u)+dest[offset+n-1-k]*u
   }
  }
  for(const word of src.m.slice(from,to)){
   const row=word.slice()
   row[1]+=shift;row[2]+=shift
   if(row[6]){row[6]=row[6].slice();for(const k of [0,1,3])row[6][k]+=shift}
   m.push(row)
  }
  const t=src.tr,lo=a/300,hi=b/300
  for(const k of series.slice(0,8)){
   const factor=k.startsWith('asr')?2:1,values=t[k]||(k==='preLimit'?t.f:null)
   if(values)tr[k].push(...values.slice(lo/factor,hi/factor))
  }
  // Kokoro word onsets are aligned to cumulative ticks minus three lead ticks.
  let cursor=0
  t.ticks.forEach((v,i)=>{
   const tick=Math.max(0,cursor-3)
   if(tick>=a/600&&tick<b/600){tr.ticks.push(v);tr.raw.push(t.raw[i])}
   cursor+=v
  })
  for(const [k,n] of Object.entries(marks))for(const row of t[k]||[]){
   if(row[0]<lo||row[0]>=hi)continue
   tr[k].push(row.map((v,i)=>i<n?Math.min(hi,Math.max(lo,v))+frame-lo:v))
  }
  frame+=hi-lo
 }
 if(tr.ticks.length!==base.tr.ticks.length||tr.ticks.reduce((n,t)=>n+t,0)*600!==count)
  throw Error(ui('Süreler hizalanamadı.','The word timings no longer match.'))
 if(!chunks.some(c=>c.src.tr.preLimit))delete tr.preLimit
 tr.eligible=Math.max(tr.eligible||0,tr.steps.length)
 m[0][11]={...base.m[0][11],trace:tr}
 return {...base,x,m,tr,zones,originalDuration:base.x.duration}
}

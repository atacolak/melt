'use strict'
// Keep the server's ordered readings separate from the transport's next passage.
const Inbox=(()=>{
 let items=[],expanded=false,release=null,loading='',blocked=false
 const finishing=new Set()
 function note(message=''){
  $('inboxError').textContent=message
  $('inboxError').hidden=!message
 }
 function remaining(){
  return items.filter(row=>row.id!==reading?.id&&!finishing.has(row.id))
 }
 function rowView(row){
  const el=node('div','','queueItem')
  const from=node('strong',row.sender||ui('Etiketsiz','Unlabelled'),'queueFrom')
  from.append(node('small',row.voice))
  const label=node('span',row.preview,'queueText')
  label.title=row.preview
  const start=button(loading===row.id?'…':ui('▶ Dinle','▶ Play'),()=>startItem(row),'queuePlay')
  const drop=button('×',()=>finish(row.id),'queueDrop')
  drop.title=ui('Sıradan çıkar','Remove from queue')
  drop.setAttribute('aria-label',drop.title)
  start.disabled=!!loading||playing
  drop.disabled=loading===row.id
  el.append(from,label,start,drop)
  return el
 }
 function paint(){
  const rows=remaining(),n=rows.length
  $('listenLive').setAttribute('aria-pressed',String(!!release))
  $('listenLive').title=release?ui('Otomatik okumayı kapat','Turn off automatic playback'):ui('Bekleyen ve yeni metinleri sırayla oku','Play waiting and incoming messages in order')
  $('inbox').hidden=!n
  $('queueCount').textContent=ui('Sıra','Queue')+' · '+n+(n>1?(expanded?' ▴':' ▾'):'')
  $('queueCount').disabled=n<2
  $('queueCount').setAttribute('aria-expanded',String(expanded&&n>1))
  $('incoming').replaceChildren(...(n?[rowView(rows[0])]:[]))
  $('moreReadings').hidden=!expanded||n<2
  $('moreReadings').replaceChildren(...(expanded?rows.slice(1).map(rowView):[]))
 }
 async function finish(id){
  if(!id||finishing.has(id))return
  finishing.add(id);paint()
  try{
   const res=await fetch('/v1/readings/'+encodeURIComponent(id)+'/done',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
   if(!res.ok)throw Error()
   items=items.filter(row=>row.id!==id)
  }catch{
   disable()
   note(ui('Sıra güncellenemedi. Bağlantıyı kontrol et.','Could not update queue. Check connection.'))
  }finally{finishing.delete(id);paint();advance()}
 }
 function ended(){
  if(reading?.id&&!reading.finished){
   reading.finished=true;readStatus()
   finish(reading.id)
  }
  blocked=false
  advance()
 }
 function disable(){
  if(release)release()
  release=null;loading='';blocked=false
  paint()
 }
 function hold(){
  if(release)blocked=true
  paint()
 }
 function resumed(){blocked=false;paint()}
 function advance(){
  if(!release||blocked||loading||playing||drag||document.querySelector('dialog[open]'))return
  if(reading?.id&&!reading.finished)return
  const row=remaining()[0]
  if(row)startItem(row)
 }
 async function startItem(row){
  if(loading||playing)return
  loading=row.id;paint();note()
  try{
   const [item]=await Promise.all([fetchItem(row.id),ctx.resume()])
   if(loading!==row.id||playing||document.querySelector('dialog[open]'))return
   const back=reading?.id?reading.back:{...captureDraft(),reading,tab,page,otherDraft,mode,reference,
    ref:$('reference').value,flow,speed,pos,selection,zoom,left,follow}
   persist()
   installReading(row.id,item,back)
   play()
  }catch(e){
   if(loading===row.id){disable();note(e.message)}
  }finally{if(loading===row.id)loading='';paint()}
 }
 async function fetchItem(id){
  const resp=await fetch('/v1/readings/'+encodeURIComponent(id),{cache:'no-store'})
  if(!resp.ok)throw Error(ui('Okuma bağlantısının süresi doldu. Metni yeniden gönder.','Reading link expired. Send the text again.'))
  const item=await resp.json()
  if(!MeltSpeech.passages(item.text).length)throw Error(ui('Metin boş.','Missing text.'))
  return item
 }
 function draft(id,item,back){
  const {text,profile,sender,voice}=item
  const {lex={},quote=profile.language==='tr'?'pause':'literal',numbers='auto'}=profile
  reading={text,id,sender,voice,back,options:{lex,quote,numbers}}
  return {...profile,current:'',draftName:profile.name,flow:'next',part:0}
 }
 function installReading(id,item,back){
  pause();discardNext();rehydrate=null;mode='b';reference=null;otherDraft=null
  const s=draft(id,item,back)
  flow='next';page=0;passages=[];loaded=null
  apply(s);switchPart(0)
 }
 function restore(saved){
  reading=saved.reading;mode=saved.mode;reference=saved.reference;otherDraft=saved.otherDraft
  tab=saved.tab;page=saved.page;flow=saved.flow;speed=saved.speed
  loaded=null;passages=[];rehydrate=saved
  apply(saved);$('reference').value=saved.ref
  switchPart(Math.min(saved.part,passages.length-1));paint()
 }
 function skip(){
  const id=reading?.id
  if(!id)return
  stopReading();reading.finished=true;blocked=false;readStatus()
  finish(id)
  if(!release)$('exitRead').click()
  else advance()
 }
 async function watch(){
  let cursor='',offline=false
  while(true){
   try{
    const res=await fetch('/v1/readings'+(cursor?'?after='+cursor:''),{cache:'no-store'})
    if(!res.ok)throw Error()
    const next=await res.json()
    if(!next.cursor||!next.items)throw Error()
    if(offline){note();offline=false}
    if(cursor===next.cursor)continue
    cursor=next.cursor;items=next.items
    paint();advance()
   }catch{
    offline=true;cursor=''
    note(ui('Sıraya bağlanılıyor…','Reconnecting to queue…'))
    await new Promise(f=>setTimeout(f,2000))
   }
  }
 }
 function init(){
  $('queueCount').onclick=()=>{expanded=!expanded;paint()}
  $('skipRead').onclick=skip
  const toggle=$('listenLive')
  // A click can race the response for an item the listener just stopped.
  // Disabling live listening cancels pending loads as well as future starts.
  toggle.disabled=false
  toggle.onclick=async()=>{
   note()
   if(release){disable();return}
   toggle.disabled=true
   try{
    await ctx.resume()
    if(!navigator.locks)throw Error(ui('Tarayıcı aktif dinlemeyi desteklemiyor.','This browser does not support live listening.'))
    await navigator.locks.request('melt-live',{ifAvailable:true},lock=>{
     toggle.disabled=false
     if(!lock){note(ui('Aktif dinleme diğer sekmede açık.','Live listening is on in another tab.'));return}
     return new Promise(unlock=>{
      release=unlock;blocked=false;paint()
      if(!playing&&reading?.id&&!reading.finished)play()
      else advance()
     })
    })
   }catch(e){disable();note(e.message)}
   finally{toggle.disabled=false}
  }
  document.addEventListener('close',advance,true)
  window.addEventListener('pagehide',disable)
  paint();watch()
 }
 return {init,paint,disable,hold,resumed,ended,restore,fetchItem,draft}
})()

'use strict'
// Keep the server's ordered readings separate from the transport's next passage.
const Inbox=(()=>{
 let items=[],expanded=false,release=null,loading='',blocked=false
 const finishing=new Set()
 // Keep routing on the listener's side. An empty sender label never matches a named subscription.
 const prefKey='meltListening'
 const key=name=>name.trim().normalize('NFC').toLowerCase()
 function preferences(){
  try{
   const {names,reconnect,armed}=JSON.parse(localStorage.getItem(prefKey))
   if(names===null||Array.isArray(names)&&names.length&&names.every(n=>typeof n==='string'&&n.trim()))
    return {names,reconnect:!!reconnect,armed:!!armed&&!!reconnect}
  }catch{}
  return {names:null,reconnect:true,armed:false}
 }
 let prefs=preferences()
 const matches=row=>prefs.names===null||prefs.names.some(name=>key(name)===key(row.sender||''))
 function save(){
  localStorage.setItem(prefKey,JSON.stringify(prefs))
 }
 function sourceLabel(){
  const names=prefs.names
  const label=names===null?ui('Gönderenler','Senders'):names[0]+(names.length>1?' +'+(names.length-1):'')
  $('senderPick').querySelector('span').textContent=label
  $('senderPick').title=names===null?ui('Tüm gönderenler','All senders'):names.join(', ')
  $('senderPick').setAttribute('aria-label',ui('Gönderenleri seç','Select senders')+' · '+$('senderPick').title)
 }
 function configure(){
  const panel=$('senderDialog'),name=$('senderName'),connect=$('senderConnect')
  const names=new Map(),selected=new Set()
  const add=n=>{if(n?.trim())names.set(key(n),n.trim())}
  let all=true
  function redraw(){
   $('senderAll').setAttribute('aria-pressed',String(all))
   $('senderOnly').setAttribute('aria-pressed',String(!all))
   $('senderChoices').replaceChildren(...Array.from(names,([k,n])=>{
    const chosen=!all&&selected.has(k)
    const choice=button((chosen?'✓ ':'')+n,()=>{
     if(!all&&selected.has(k))selected.delete(k)
     else selected.add(k)
     all=false;redraw()
    })
    choice.type='button'
    choice.setAttribute('aria-pressed',String(chosen))
    return choice
   }))
   validate()
  }
  function validate(){
   const n=name.value.trim()
   $('senderAdd').disabled=!n
   const count=selected.size+Number(!!n&&!selected.has(key(n)))
   connect.disabled=!(all&&!n)&&!count
   $('senderInfo').textContent=all&&!n?ui('Etiketsiz mesajlar dahil','Includes unlabelled messages'):
    count?count+ui(' gönderen',count===1?' sender':' senders'):ui('Bir ad yaz veya listeden seç.','Enter a name or pick one above.')
   $('senderExample').textContent='--sender '+(n||names.get([...selected][0])||'agy')
  }
  function include(){
   if(!name.value.trim())return
   add(name.value);selected.add(key(name.value));all=false
   name.value='';redraw();name.focus()
  }
  $('senderPick').onclick=()=>{
   all=prefs.names===null;name.value='';selected.clear();names.clear()
   for(const n of prefs.names||[]){add(n);selected.add(key(n))}
   add(reading?.sender)
   for(const row of items)add(row.sender)
   $('reconnect').checked=prefs.reconnect
   connect.textContent=release?ui('Uygula','Apply'):ui('Bağlan','Connect')
   redraw();panel.showModal();name.focus()
  }
  $('senderAll').onclick=()=>{all=true;name.value='';selected.clear();redraw()}
  $('senderOnly').onclick=()=>{all=false;redraw();name.focus()}
  $('senderAdd').onclick=include
  name.oninput=validate
  name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();include()}}
  $('senderCancel').onclick=()=>panel.close()
  $('senderForm').onsubmit=e=>{
   e.preventDefault();include()
   if(connect.disabled)return
   const next={names:all?null:[...selected].map(k=>names.get(k)),reconnect:$('reconnect').checked}
   panel.close()
   if(release){prefs={...next,armed:next.reconnect};save();paint();advance()}
   else enable(next)
  }
  $('senderPick').disabled=false
 }
 function note(message=''){
  $('inboxError').textContent=message
  $('inboxError').hidden=!message
 }
 function remaining(){
  return items.filter(row=>row.id!==reading?.id&&!finishing.has(row.id))
 }
 function rowView(row){
  const el=node('div','','queueItem')
  el.dataset.auto=String(!!release&&matches(row))
  if(release&&!matches(row))el.title=ui('Elle dinlenir','Manual playback only')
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
  sourceLabel()
  const rows=remaining(),n=rows.length
  $('listenLive').setAttribute('aria-pressed',String(!!release))
  $('listenLive').title=release?ui('Otomatik okumayı kapat','Turn off automatic playback'):ui('Otomatik oku','Play automatically')+' · '+$('senderPick').title
  $('badge').hidden=!n
  $('badge').textContent=n
  $('emptyQueue').hidden=!!n
  $('stopLive').hidden=!release
  $('inboxTab').classList.toggle('listening',!!release)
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
 function disable(leaving=false){
  if(release){
   if(!leaving&&prefs.armed){prefs.armed=false;save()}
   release()
  }
  release=null;loading='';blocked=false
  paint()
 }
 function hold(){
  if(release)blocked=true
  paint()
 }
 function resumed(){blocked=false;paint()}
 function advance(){
  if(!release||blocked||loading||playing||drag||document.activeElement===$('tryText')||document.querySelector('dialog[open]'))return
  const row=remaining().find(matches)
  if(row)startItem(row,true)
 }
 async function startItem(row,automatic=false){
  if(loading||playing)return
  loading=row.id;paint();note()
  try{
   const [item]=await Promise.all([fetchItem(row.id),ctx.resume()])
   if(loading!==row.id||playing||document.activeElement===$('tryText')||document.querySelector('dialog[open]'))return
   if(automatic&&(!release||blocked||!matches(row)||!items.some(item=>item.id===row.id)))return
   const back=reading?.id?reading.back:{...captureDraft(),reading,tab,page,otherDraft,mode,reference,workspace,
    ref:$('reference').value,flow,speed,pos,selection,zoom,left,follow}
   persist()
   installReading(row.id,item,back)
   play()
  }catch(e){
   if(loading===row.id){disable();note(e.message)}
  }finally{if(loading===row.id)loading='';paint();advance()}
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
  reading={text,id,sender,voice,profile,back,options:{lex,quote,numbers}}
  return {...pendingProfile('voice',voice,profile),current:'',draftName:profile.name,flow:'next',part:0}
 }
 function installReading(id,item,back){
  pause();discardNext();rehydrate=null;mode='b';reference=null;otherDraft=null
  const s=draft(id,item,back)
  flow='next';page=0;passages=[];loaded=null
  apply(s);switchPart(0);changeWorkspace('inbox')
 }
 function restore(saved){
  reading=saved.reading;mode=saved.mode;reference=saved.reference;otherDraft=saved.otherDraft
  tab=saved.tab;page=saved.page;flow=saved.flow;speed=saved.speed
  loaded=null;passages=[];rehydrate=saved
  apply(saved.current?{...saved,...pendingProfile('profile',saved.current,JSON.parse(localStorage.land8||'{}')[saved.current])}:saved);$('reference').value=saved.ref
  switchPart(Math.min(saved.part,passages.length-1));changeWorkspace(saved.workspace||'design');paint()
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
 async function enable(next,restoring=false){
  const toggle=$('listenLive')
  if(release||toggle.disabled)return
  note();toggle.disabled=true
  try{
   // Browsers can leave resume() pending until a user gesture. Never block the toggle on that promise.
   await Promise.race([ctx.resume(),new Promise(resolve=>setTimeout(resolve,650))])
   if(ctx.state!=='running'){
    note(ui('Ses için Otomatik oku’ya tıkla.','Click Auto-play to enable audio.'))
    return
   }
   if(!navigator.locks)throw Error(ui('Tarayıcı aktif dinlemeyi desteklemiyor.','This browser does not support live listening.'))
   await navigator.locks.request('melt-live',{ifAvailable:true},lock=>{
    toggle.disabled=false
    if(!lock){if(!restoring)note(ui('Otomatik okuma diğer sekmede açık.','Auto-play is on in another tab.'));return}
    return new Promise(unlock=>{
     release=unlock;blocked=false
     prefs={...next,armed:next.reconnect};save();paint()
     if(!playing&&reading?.id&&!reading.finished&&matches(reading))play()
     else advance()
    })
   })
  }catch(e){disable();note(e.message)}
  finally{toggle.disabled=false}
 }
 function init(){
  $('queueCount').onclick=()=>{expanded=!expanded;paint()}
  $('skipRead').onclick=skip
  const toggle=$('listenLive')
  toggle.disabled=false
  toggle.onclick=()=>{if(release){disable();note()}else enable(prefs)}
  $('stopLive').onclick=()=>disable()
  configure()
  window.addEventListener('storage',e=>{
   if(e.key===prefKey&&!release){prefs=preferences();paint()}
  })
  document.addEventListener('close',advance,true)
  $('tryText').addEventListener('blur',()=>setTimeout(advance,0))
  window.addEventListener('pagehide',()=>disable(true))
  window.addEventListener('pageshow',e=>{if(e.persisted&&prefs.armed)enable(prefs,true)})
  paint();watch()
  if(prefs.armed&&!reading&&!document.querySelector('dialog[open]'))enable(prefs,true)
 }
 return {init,paint,disable,hold,resumed,ended,restore,fetchItem,draft}
})()

'use strict'
const Readings=(()=>{
 const el=(name,label,cls)=>{
  let v=document.createElement(name)
  if(label)v.textContent=label
  if(cls)v.className=cls
  return v
 }
 const btn=(label,click,cls)=>{let b=el('button',label,cls);b.type='button';b.onclick=click;return b}
 const group=(cls,...children)=>{let d=el('div',null,cls);d.append(...children);return d}
 const dialog=el('dialog');dialog.id='readings';document.body.append(dialog)
 const title=ui('Telaffuz','Pronunciation')
 dialog.setAttribute('aria-label',title)
 let examples={},suggestTimer,requestId=0
 const drafts=new Map()
 const format=el('select'),hint=el('small'),fieldName=el('span')
 format.id='pronunciationFormat'
 format.setAttribute('aria-label','IPA / ABC')
 format.append(new Option(ui('Yazım','Spelling'),'spelling'),new Option('IPA · Kokoro','phonetic'))
 const term=el('input'),spelling=el('input'),status=el('small',null,'r-status'),suggestions=group('r-line r-list')
 term.type=spelling.type='text';term.maxLength=50;spelling.maxLength=79
 term.id='pronWord';spelling.id='pronEntry';status.setAttribute('role','status')
 const field=(txt,input)=>{let l=el('label',txt);l.append(input);return l}
 const context=group('r-context'),saved=group('r-line r-list'),summary=el('summary'),list=el('details')
 list.append(summary,saved)
 const name=el('small'),shadow=el('small',null,'r-shadow')
 let state={revision:'',entries:{}},voice,seq=0,seen='',line=[],onChange=()=>{},busy=false
 const mode=()=>speechOptions()
 const fold=s=>s.trim().toLocaleLowerCase(mode().language).replaceAll('’',"'").replace(/[‐‑]/g,'-')
 function clean(s){return fold(s).replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'')}
 const key=()=>fold(term.value), stamp=()=>JSON.stringify([key(),format.value,spelling.value.trim()])
 const entry=()=>Object.hasOwn(state.entries,key())?state.entries[key()]:null
 const example=()=>Object.hasOwn(examples,key())?examples[key()]:[]
 const draftId=()=>mode().language+'|'+mode().engine+'|'+key()
 const modelPhones=()=>loaded?.m.find(w=>clean(w[0])===key())?.[10]||''
 const savedFormat=()=>entry()?.format||'spelling'
 const changed=()=>!entry()||entry().spelling!==spelling.value.trim()||format.value!==savedFormat()
 function remember(){
  if(!key())return
  if(changed())drafts.set(draftId(),{value:spelling.value,format:format.value,seen,base:JSON.stringify(entry())})
  else drafts.delete(draftId())
 }
 function stop(){seq++;if(busy==='listen'){busy=false;sync()}if(voice){voice.onended=null;voice.stop();voice=null}}
 function sync(){
  const valid=!!key()&&!!spelling.value.trim()
  close.disabled=busy==='save';old.disabled=busy||!key();trial.disabled=busy||!valid
  learn.disabled=busy||!valid||seen!==stamp()||!changed()
  forget.hidden=!entry();forget.disabled=busy
  term.disabled=spelling.disabled=format.disabled=!!busy
  const phonetic=format.value==='phonetic'
  fieldName.textContent=phonetic?ui('Fonetik','Phonetic'):ui('Okunuşu yaz','Spell it as it sounds')
  spelling.placeholder=phonetic?ui('Fonemleri gir','Enter phonemes'):ui('Okunuşu yaz','Enter a pronunciation')
  term.placeholder=ui('Bir kelime gir','Enter a word')
  const saved=!!entry()&&!changed()
  const draft=drafts.has(draftId())&&!saved
  const note=saved?ui('Ortak kayıtta','Saved in dictionary'):draft?ui('Taslak · kaydedilmedi','Draft · not saved'):spelling.value?ui('Öneri · kaydedilmedi','Suggestion · not saved'):''
  hint.textContent=[note,phonetic?ui('IPA veya Kokoro · ˈ ana vurgu · ˌ yan vurgu','IPA or Kokoro · ˈ primary stress · ˌ secondary stress'):'',key().includes('-')?ui('Tireli kelimenin tamamı eşleşir.','Matches the whole hyphenated term.'):''].filter(Boolean).join(' · ')
  suggestions.hidden=phonetic
  name.textContent=(mode().engine==='kikiri-nisan'?'Nisan':current||draftName||$('voice').value)+' · '+(entry()?ui('Kayıtlı okunuş','Saved reading')+'  '+entry().spelling:ui('Modelin okunuşu','Model reading'))
  let local=Object.keys(scriptSettings().lex)
  shadow.textContent=local.some(s=>fold(s)===key())?ui('Bu kelimeyi tarayıcıdaki kişisel sözlük değiştiriyor. Ortak okunuşu duymak için oradaki satırı kaldır.','A browser override takes priority. Remove it in the studio to hear the shared reading.'):''
  for(let b of context.children)b.setAttribute('aria-pressed',String(clean(b.textContent)===key()))
 }
 function choose(word){
  if(busy)return
  stop();seen='';term.value=word
  let draft=drafts.get(draftId())
  if(draft&&draft.base!==JSON.stringify(entry())){drafts.delete(draftId());draft=null}
  format.value=draft?.format||savedFormat()
  spelling.value=draft?.value??entry()?.spelling??''
  seen=draft?.seen||''
  const update=()=>suggestions.replaceChildren(...example().map(e=>btn(e,()=>{if(!busy){spelling.value=e;edit()}})))
  update()
  clearTimeout(suggestTimer)
  let token=key()
  if(!Object.hasOwn(examples,token)&&/^[\p{L}-]{8,50}$/u.test(token))suggestTimer=setTimeout(async()=>{
   try{
    let result=await call({action:'suggest',term:token})
    examples[token]=result.suggestions
    if(!dialog.open||key()!==token)return
    update()
    sync()
   }catch{}
  },260)
  status.textContent='';sync()
 }
 function edit(){stop();seen='';remember();status.textContent='';sync()}
 format.onchange=()=>{
  spelling.value=format.value===savedFormat()&&entry()?entry().spelling:
    format.value==='phonetic'?(entry()?.phones||modelPhones()):''
  edit();spelling.focus();spelling.select()
 }
 term.oninput=()=>{let a=term.selectionStart;choose(term.value);term.setSelectionRange(a,a)}
 spelling.oninput=edit
 async function call(data){
  let r=await fetch('/v1/pronunciations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,...mode()})})
  if(!r.ok)throw Error((await r.json()).error.message)
  return r.json()
 }
 function adopt(next){
  let changed=state.revision!==next.revision
  state=next;examples={...next.examples}
  let names=Object.keys(state.entries).sort()
  list.hidden=!names.length
  summary.textContent=ui('Ortak sözlük','Shared dictionary')+' · '+names.length
  saved.replaceChildren(...names.map(t=>btn(t+' → '+state.entries[t].spelling,()=>choose(t))))
  if(changed)onChange()
 }
 async function refresh(){let ticket=++requestId,next=await call({action:'list'});if(ticket===requestId)adopt(next)}
 async function run(action){
  if(busy)return
  stop();let ticket=seq,word=key(),as=spelling.value.trim()
  let listening=action==='current'||action==='preview'
  busy=listening?'listen':'save';sync()
  status.textContent=listening?ui('Ses hazırlanıyor…','Rendering…'):ui('Kaydediliyor…','Saving…')
  try{
   if(!listening){
    let next=await call({action,term:word,spelling:as,format:format.value,revision:state.revision})
    requestId++;drafts.delete(draftId());adopt(next);seen=''
    if(action==='remove'){busy=false;choose(word)}
    status.textContent=action==='remove'?ui('Ortak kayıt silindi.','Shared entry removed.'):ui('Stüdyo, tasarım ve TTS için kaydedildi.','Saved for the studio, designer and TTS.')
    return
   }
   await ctx.resume()
   if(seq!==ticket)return
   let candidate=action==='preview'?await call({action,term:word,spelling:as,format:format.value}):null
   if(seq!==ticket)return
   let useLine=line.some(w=>clean(w)===word)&&inLine.checked
   let text=useLine?line.join(' '):word
   let req=demoRequest(text);req.lex={...req.lex}
   if(candidate){
    for(let t of Object.keys(req.lex))if(fold(t)===word)delete req.lex[t]
    req.lex[word]='/'+candidate.phones+'/'
   }
   req.trace=false
   let res=await fetch('/take',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req)})
   if(!res.ok)throw Error((await res.text()).slice(0,160))
   let data=await res.arrayBuffer(),n=new DataView(data).getUint32(0,true)
   let m=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,n))),x=await ctx.decodeAudioData(data.slice(n+4))
   if(seq!==ticket)return
   if(candidate&&!m.some(w=>clean(w[0])===word&&w[10]===candidate.phones))throw Error(ui('Kelime eşleşmedi. Tek başına dene.','No match. Try the word alone.'))
   let audio=auditionBuffer({x,m},0,false)
   voice=ctx.createBufferSource();voice.buffer=audio.buffer;voice.connect(ctx.destination)
   let label=candidate?as+'  →  /'+candidate.phones+'/':ui('Şu an · ','Current · ')+word
   status.textContent='▶ '+label
   voice.onended=()=>{voice=null;status.textContent=label}
   voice.start()
   if(candidate){seen=stamp();remember()}
  }catch(e){if(seq===ticket)status.textContent=e.message}
  finally{if(seq===ticket||!listening){busy=false;sync()}}
 }
 const old=btn(ui('▶ Şu anki','▶ Current'),()=>run('current'))
 const trial=btn(ui('▶ Dene','▶ Preview'),()=>run('preview'))
 const learn=btn(ui('Sözlüğe kaydet','Save to dictionary'),()=>run('save'),'primary')
 const forget=btn(ui('Kaydı sil','Forget'),()=>run('remove'))
 const inLine=el('input');inLine.type='checkbox'
 const together=el('label',ui('Cümle içinde','In context'));together.prepend(inLine)
 inLine.onchange=edit
 const inputField=el('label')
 inputField.append(fieldName,spelling)
 const close=btn(ui('Kapat','Close'),()=>dialog.close())
 const stopButton=btn(ui('Durdur','Stop'),()=>{stop();status.textContent=''})
 const match=group('r-flex r-mode',together,format)
 const caption=el('small',ui('Yeni okunuşu dinledikten sonra tüm sesler için kaydedebilirsin.','Preview the new pronunciation before saving it for all voices.'))
 list.hidden=true
 dialog.append(group('r-flex',group('r-title',el('strong',title),name),close),context,
 match,group('r-inputs',field(ui('Kelime','Word'),term),inputField),
 suggestions,hint,shadow,group('r-line r-actions',old,trial,stopButton),status,
 group('r-foot r-flex',caption,learn),group('r-flex r-saved',list,forget))
 dialog.onclose=()=>{stop();clearTimeout(suggestTimer)}
 dialog.oncancel=e=>{if(busy==='save')e.preventDefault()}
 async function open(word){
  pause();demo?.stop();stopVowels()
  let words=loaded?.m.map(w=>w[0])||[]
  let index=word?words.findIndex(w=>clean(w)===clean(word)):highlight
  index=Math.max(0,index)
  line=words.slice(Math.max(0,index-4),index+5).filter(Boolean)
  context.replaceChildren(...line.map(w=>btn(w,()=>choose(clean(w)))))
  context.hidden=!line.length
  inLine.checked=false
  choose(clean(word||words[index]||''))
  dialog.showModal(); (term.value?spelling:term).focus()
  let before=stamp()
  try{await refresh();if(dialog.open&&!busy&&!seen&&before===stamp())choose(term.value)}catch(e){status.textContent=e.message}
 }
 const launcher=btn(title,()=>open())
 launcher.id='pronounce'
 $('retake').before(launcher)
 async function init(fn){
  try{await refresh()}catch(e){status.textContent=e.message}
  onChange=fn
  const check=()=>{if(!document.hidden&&!dialog.open&&!playing)refresh().catch(()=>{})}
  window.addEventListener('focus',check)
  setInterval(check,10000)
 }
 return {open,init,refresh,get revision(){return state.revision}}
})()

function renderPreview({x,m},p,seed,restricted,phones,wordStutters){
 const e=new Engine(24000)
 e.set({params:p,seed});e.ev=m
 const plan=makePlan(e,m,x,null,restricted,new Set(phones),false,{wordStutters,language:speechOptions().language})
 e.set({ev:m,left:x.getChannelData(0),right:x.getChannelData(1),running:true,plan});e.once=true
 const chunks=[],starts=[],ticks=[]
 const marks=Object.entries(plan.reps).map(([i,b])=>m[i][1]+b[2]+(b[6]||0))
 let n=0
 while(e.running&&e.pos<x.length){
  while(starts.length<m.length&&e.pos>=m[starts.length][1]*24)starts.push(n/24000)
  while(ticks.length<marks.length&&e.pos>=marks[ticks.length]*24)ticks.push(n/24000)
  const v=new Float32Array(128);e.render([v]);chunks.push(v);n+=128
  if(n>24000*90)throw Error('90 s')
 }
 const buffer=ctx.createBuffer(1,n,24000)
 chunks.forEach((part,i)=>buffer.copyToChannel(part,0,i*128))
 return {buffer,starts,ticks,plan,p}
}

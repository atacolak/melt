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
 const style=el('style',`
 #readings{color:#ebeef2;background:#1b1e22;border:1px solid #42464b;padding:20px;width:min(546px,94vw);max-height:90dvh;overflow:auto;border-radius:12px;text-align:left;font:13px/1.45 system-ui}
 #readings .r-flex,#readings .r-line{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
 #readings .r-flex{justify-content:space-between}
 #readings strong{font-size:18px}
 #readings label{display:block;flex:1 1 180px;color:#c9cbd2;font:12px system-ui}
 #readings input{display:block;width:100%;margin:6px 0 0;padding:9px;font:15px system-ui;background:#101316;border:1px solid #454b53;border-radius:6px;color:white}
 #readings .r-line{margin:10px 0}
 #readings .r-foot{padding-top:13px;margin-top:14px;border-top:1px solid #343940}
 #readings small{display:block;color:#a9afb8;line-height:1.5;font-size:12px}
 #readings .r-status{color:#93e4ce;min-height:22px;overflow-wrap:anywhere}
 #readings .r-context{background:#14171a;border-radius:6px;padding:8px 10px;margin:12px 0;color:#bbc1cb}
 #readings .r-context button{font-size:13px;margin:1px;padding:3px;background:none;border-color:transparent;color:inherit}
 #readings .r-context button:hover,#readings button[aria-pressed=true]{color:#ffb07f;background:#352a24;border-color:#805338}
 #readings .r-list{max-height:160px;overflow:auto}
 #readings .r-list button{font-size:12px;padding:4px 7px}
 #readings button:disabled{opacity:.43;cursor:default}
 #readings button:focus-visible,#readings input:focus-visible{outline:2px solid #8ddbc6}
 #readings .r-actions button{flex:1}
 #readings .r-actions button:last-child{flex:0 auto}
 #readings summary{font-size:12px;color:#bbc3cf}
 #readings .r-shadow{color:#ffba8d}
 #readings button[hidden]{display:none}
 #pronounce{color:#8fddc5}
 `)
 document.head.append(style)
 let examples={},suggestTimer,requestId=0
 const term=el('input'),spelling=el('input'),status=el('small',null,'r-status'),suggestions=group('r-line r-list')
 term.type=spelling.type='text';term.maxLength=50;spelling.maxLength=79
 term.placeholder='technocapital';spelling.placeholder='techno capital'
 const field=(txt,input)=>{let l=el('label',txt);l.append(input);return l}
 const context=group('r-context'),saved=group('r-line r-list'),summary=el('summary'),list=el('details')
 list.append(summary,saved)
 const name=el('small'),shadow=el('small',null,'r-shadow')
 let state={revision:'',entries:{}},voice,seq=0,seen='',line=[],onChange=()=>{},busy=false
 const mode=()=>speechOptions()
 const fold=s=>s.trim().toLocaleLowerCase(mode().language).replaceAll('’',"'")
 function clean(s){return fold(s).replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'')}
 const key=()=>fold(term.value), stamp=()=>JSON.stringify([key(),spelling.value.trim()])
 const entry=()=>Object.hasOwn(state.entries,key())?state.entries[key()]:null
 const example=()=>Object.hasOwn(examples,key())?examples[key()]:[]
 function stop(){seq++;if(voice){voice.onended=null;voice.stop();voice=null}}
 function sync(){
  const valid=!!key()&&!!spelling.value.trim()
  old.disabled=busy||!key();trial.disabled=busy||!valid
  learn.disabled=busy||!valid||seen!==stamp()||entry()?.spelling===spelling.value.trim()
  forget.hidden=!entry();forget.disabled=busy
  term.disabled=spelling.disabled=busy
  name.textContent=(mode().engine==='kikiri-nisan'?'Nisan':current||$('voice').value)+' · '+(entry()?ui('Kayıtlı okunuş','Saved reading')+'  '+entry().spelling:ui('Modelin okunuşu','Model reading'))
  let local=(mode().language==='tr'?localStorage.meltLexTR27:localStorage.meltLex13)||''
  shadow.textContent=local.split('\n').some(s=>fold(s.split('=')[0])===key())?ui('Bu kelimeyi tarayıcıdaki kişisel sözlük değiştiriyor. Ortak okunuşu duymak için oradaki satırı kaldır.','A browser override takes priority. Remove it in the studio to hear the shared reading.'):''
  for(let b of context.children)b.setAttribute('aria-pressed',String(clean(b.textContent)===key()))
 }
 function choose(word){
  if(busy)return
  stop();seen='';term.value=word
  spelling.value=entry()?.spelling||example()[0]||''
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
    if(!busy&&!spelling.value&&!seen){spelling.value=example()[0]||'';sync()}
   }catch{}
  },260)
  status.textContent='';sync()
 }
 function edit(){stop();seen='';status.textContent='';sync()}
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
  summary.textContent=ui('Ortak sözlük','Shared dictionary')+' · '+names.length
  saved.replaceChildren(...names.map(t=>btn(t+' → '+state.entries[t].spelling,()=>choose(t))))
  if(changed)onChange()
 }
 async function refresh(){let ticket=++requestId,next=await call({action:'list'});if(ticket===requestId)adopt(next)}
 async function run(action){
  if(busy)return
  stop();let ticket=seq,word=key(),as=spelling.value.trim()
  let listening=action==='current'||action==='preview'
  busy=true;sync()
  status.textContent=listening?ui('Ses hazırlanıyor…','Rendering…'):ui('Kaydediliyor…','Saving…')
  try{
   if(!listening){
    let next=await call({action,term:word,spelling:as,revision:state.revision})
    adopt(next);seen=''
    status.textContent=action==='remove'?ui('Ortak kayıt silindi.','Shared entry removed.'):ui('Stüdyo, tasarım ve TTS için kaydedildi.','Saved for the studio, designer and TTS.')
    return
   }
   await ctx.resume()
   let candidate=action==='preview'?await call({action,term:word,spelling:as}):null
   if(seq!==ticket)return
   let useLine=line.some(w=>clean(w)===word)&&inLine.checked
   let text=useLine?line.join(' '):word
   let req=demoRequest(text)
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
   let label=candidate?'B · '+as:'A · '+word
   status.textContent='▶ '+label
   voice.onended=()=>{voice=null;status.textContent=label}
   voice.start()
   if(candidate)seen=stamp()
  }catch(e){if(seq===ticket)status.textContent=e.message}
  finally{busy=false;sync()}
 }
 const old=btn(ui('▶ A · Şu an','▶ A · Current'),()=>run('current'))
 const trial=btn(ui('▶ B · Dene','▶ B · Try'),()=>run('preview'))
 const learn=btn(ui('B’yi öğret','Save B'),()=>run('save'),'primary')
 const forget=btn(ui('Kaydı sil','Forget'),()=>run('remove'))
 const inLine=el('input');inLine.type='checkbox'
 const together=el('label',ui('Cümle içinde','In context'));together.prepend(inLine)
 inLine.style.cssText='display:inline;width:auto;margin:0 7px 0 0'
 inLine.onchange=edit
 dialog.append(group('r-flex',el('strong',title),btn(ui('Kapat','Close'),()=>dialog.close())),name,context,
 group('r-line',field(ui('Kelime','Word'),term),field(ui('Okunuşu yaz','Spell it as it sounds'),spelling)),
 suggestions,shadow,group('r-flex',together,btn(ui('Durdur','Stop'),()=>{stop();status.textContent=''})),
 group('r-line r-actions',old,trial,learn),status,el('small',ui('B’yi dinle, beğenirsen öğret. Kayıt aynı kelimeyi tüm karakterlerde ve TTS’te değiştirir.','Listen to B before saving. A saved word applies to every character and TTS.')),
 group('r-foot r-flex',list,forget))
 dialog.onclose=stop
 async function open(word){
  let tr=mode().language==='tr'
  term.placeholder=tr?'İstanbul':'technocapital';spelling.placeholder=tr?'is tan bul':'techno capital'
  pause();demo?.stop();stopVowels()
  let words=loaded?.m.map(w=>w[0])||[]
  let index=word?words.findIndex(w=>clean(w)===clean(word)):highlight
  if(!word&&index<=0){let i=words.findIndex(w=>examples[clean(w)]?.length);if(i>=0)index=i}
  index=Math.max(0,index)
  line=words.slice(Math.max(0,index-4),index+5).filter(Boolean)
  context.replaceChildren(...line.map(w=>btn(w,()=>choose(clean(w)))))
  context.hidden=!line.length
  inLine.checked=false
  choose(clean(word||words[index]||term.placeholder))
  dialog.showModal()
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

function renderPreview({x,m},p,seed,restricted,phones){
 const e=new Engine(24000)
 e.set({params:p,seed});e.ev=m
 const plan=makePlan(e,m,x,null,restricted,new Set(phones),false)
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

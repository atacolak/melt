import subprocess
import os,sys,time,io,struct,traceback,select,json,copy
from pathlib import Path
os.chdir(Path(__file__).parent)
out=sys.stdout.buffer
sys.stdout=sys.stderr
os.environ.update(HF_HUB_OFFLINE='1',OMP_NUM_THREADS='3',OPENBLAS_NUM_THREADS='1')
import torch
from frontend import *
from kokoro import KModel
import anatomy
try:
 import turkish
except ModuleNotFoundError as exc:
 if exc.name!='turkish':raise
 turkish=None
from mixland import render_audio
import numpy as np,soundfile as sf
base=Path(os.environ.get('MELT_MODEL_DIR', Path.home()/'.local/share/melt-kokoro/en'))
if not (base/'config.json').is_file():raise SystemExit('Run python fetch_model.py before starting MELT')
vocab=set(json.load(open(base/'config.json'))['vocab'])
torch.set_num_threads(3)
models={}
nisan=None
kikiri=Path.home()/'.local/share/melt-kokoro/kikiri-epoch7'
packs=[torch.load(base/'voices'/f'{v}.pt',map_location='cpu',weights_only=True) for v in ('af_kore','am_onyx','af_heart','am_echo','bf_emma','bm_george')]
extra=('af_sarah','af_sky','am_michael','bf_alice','bm_lewis','af_bella','af_nova','am_fenrir')
packs.extend(torch.load(base/'voices'/f'{v}.pt',map_location='cpu',weights_only=True) for v in extra)
if any(p.shape!=packs[0].shape or not torch.isfinite(p).all() for p in packs):raise RuntimeError('Ses dosyası bozuk')
from wordfreq import zipf_frequency
def suggest(term,lang='en'):
 # Search on explicit user request only. Never add an event, rewrite
 # text or change the rarity score just because a split is possible.
 if '-' in term:return [term.replace('-',' ')]
 if len(term)<8 or not term.isalpha():return []
 def score(w):return zipf_frequency(w,lang,wordlist='best')
 if score(term):return []
 choices=[]
 for i in range(4,len(term)-3):
  left,right=term[:i],term[i:]
  a,b=score(left),score(right)
  if min(a,b)>=2.6:choices.append((min(a,b),left+' '+right))
 return [s for _,s in sorted(choices,reverse=True)[:2]]

def vowel_core(ph,samples):
 # Use vowel times as bounds, not as exact acoustic landmarks. Score
 # contiguous 25 ms windows on the dry decoder signal, 5 ms apart.
 best=0.;core=None
 for phone,l,h in ph:
  name=phone.strip('ˈˌ')
  if not name or name[0] not in anatomy.NUCLEI or name in ('ə','ᵊ','ɐ') or h-l<75:continue
  y=samples[max(0,l*24):h*24:4]
  if len(y)<450:continue
  frames=np.lib.stride_tricks.sliding_window_view(y,150)[::30]
  frames=frames-frames.mean(1,keepdims=True)
  rms=np.sqrt(np.mean(frames**2,axis=1))
  # Real cepstral peaks are not required. Reject noise and closures via
  # autocorrelation at plausible pitch periods (signal decimated to 6 kHz).
  spec=np.fft.rfft(frames,320)
  ac=np.fft.irfft(spec.real**2+spec.imag**2,320)[:,0:76]
  strength=(ac[:,15:]/(ac[:,0:1]+1e-9)*150/(150-np.arange(15,76))).max(1).clip(0,1)
  quality=np.minimum(1,rms/.075)*strength
  valid=(rms>.023)&(strength>.40)&(quality>.28)
  edges=np.flatnonzero(np.diff(np.r_[False,valid,False])).reshape(-1,2)
  for a,b in edges:
   left=max(10,int(a)*5+5);right=min(h-l-5,int(b)*5+15)
   if right-left<36:continue
   score=float(quality[a:b].mean())*min(1,(right-left)/72)*(1.35 if 'ˈ' in phone else 1)
   if score>best:
    best=score;core=[name,int(l-ph[0][1]+left),int(right-left)]
 if core:
  # Relative to the loudest 25 ms in the same word. A fixed analysis
  # window keeps this filter stable when the playback grain length moves.
  _,offset,size=core
  start=ph[0][1]*24
  word=samples[start:ph[-1][2]*24]
  mid=24*offset+12*size
  half=min(600,12*size)
  ref=word[:len(word)//600*600].reshape(-1,600).std(1).max()
  strength=word[mid-half:mid+half].std()
  core.append(round(max(0.,20*float(np.log10((ref+1e-7)/(strength+1e-7)))),2))
 return core
def info(w,ph,samples,lang):
 name=(turkish.lower(w[0]) if lang=='tr' else w[0].lower()).strip(marks+'“”"')
 name=name.strip('()[]{}./').replace('’',"'")
 z=zipf_frequency(name,lang,wordlist='best') if re.fullmatch(r"[^\W\d_]+(?:['-][^\W\d_]+)*",name) else 0
 candidates=[]
 seq=[c.strip('ˈˌ') for c,l,h in ph]
 vowels='aæeoɐəʌɪɔiʊuɛɜɑɒʊᵊɯøyœɨ'
 for j,c in enumerate(seq):
  if not c or c[0] not in vowels or ph[j][2]-ph[j][1]<45:continue
  for a,b,group in [(j-1,j,3 if j==1 else 4),(j,j+1,5)]:
   if a<0 or b>=len(seq) or not seq[a] or not seq[b]:continue
   if group==5 and seq[b][0] in vowels or group!=5 and seq[a][0] in vowels:continue
   if group==3 and w[3]==1:continue
   begin=ph[a][1];end=ph[b][2]
   if end-begin>=65 and ph[a][2]>begin and ph[b][2]>ph[b][1]:
    candidates.append([group,seq[a]+seq[b],begin-w[1],end-begin,ph[b][1]-begin])
 # Also expose the actual word tail. A former VC option can overlap this one.
 if len(seq)>1 and seq[-1] and seq[-2] and any(q[0] in vowels+'ᵊ' for q in seq[-2:]):
  l=ph[-2][1];r=ph[-1][2]
  if r-l>=65 and ph[-1][2]>ph[-1][1] and ph[-2][2]>l:
   candidates.append([6,''.join(seq[-2:]),l-w[1],r-l,ph[-1][1]-l])
 return [z,candidates,vowel_core(ph,samples)]
def cap(mod,args):
 global f
 f=args[1].flatten().detach().cpu().numpy()
effects=None
def postprocess(data):
 # Share Node's compiled engine for the lifetime of this serial worker.
 global effects
 if effects is None or effects.poll() is not None:
  effects=subprocess.Popen(['node','speech.cjs'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
 try:
  effects.stdin.write(struct.pack('<I',len(data))+data);effects.stdin.flush()
  if not select.select([effects.stdout],[],[],30)[0]:raise TimeoutError
  n,=struct.unpack('<I',effects.stdout.read(4))
  data=effects.stdout.read(n)
  if not n or len(data)!=n:raise EOFError
  return data
 except Exception:
  effects.kill();effects.wait();effects=None;raise
def load_model(core):
 if core not in models:
  if core=='kikiri':
   model=KModel(repo_id='duxx/kikiri-turkish-base',config=str(kikiri/'config.json'),model=str(kikiri/'verified.pth')).eval()
  else:model=KModel(repo_id='hexgrad/Kokoro-82M',config=str(base/'config.json'),model=str(base/'kokoro-v1_0.pth')).eval()
  # Both networks must share a device for the mixed decoder. Keep the same
  # device for the lifetime of this serial worker, including a CPU start.
  if models:model=model.to(next(iter(models.values())).device)
  elif torch.cuda.is_available() and torch.cuda.mem_get_info()[0]>2400*1024**2:model=model.cuda()
  model.decoder.register_forward_pre_hook(cap)
  models[core]=model
 return models[core]

def voice_decoder(model,route):
 if route==0:return model.decoder
 original=load_model('kokoro').decoder
 if route==1:return original
 # Keep Kikiri's acoustic blocks, then use Kokoro's waveform generator.
 # Copy the module table only. Never swap a module on a cached network.
 decoder=copy.copy(model.decoder)
 decoder._modules=model.decoder._modules.copy()
 decoder.generator=original.generator
 return decoder

@lru_cache(maxsize=32)
def resolve_profile(raw):
 try:
  data=subprocess.run(['node','profile.cjs'],input=raw,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=5)
  plan=json.loads(data.stdout)
  anatomy.config(plan['design'])
  return plan
 except (subprocess.SubprocessError,TypeError,KeyError) as exc:
  raise ValueError('Invalid character snapshot') from exc

def run(req):
 global nisan
 lang=req.get('language','en')
 if lang=='tr' and turkish is None:raise ValueError('This installation supports English synthesis only.')
 engine=req.get('engine','kikiri' if lang=='tr' else 'kokoro')
 if lang not in ('en','tr') or engine not in ('kokoro','kikiri','kikiri-nisan') or (lang=='en' and engine!='kokoro'):raise ValueError('Invalid language or engine')
 if '_profile' in req:
  plan=resolve_profile(json.dumps(req['_profile'],sort_keys=True).encode())
  if req.get('_validate'):return b'{}'
  req=dict(req,design=plan['design'],_speech=plan['settings'],opts=[0,0,0,plan['voiceIndex'],0,-1,0,0])
 if '_suggest' in req:return json.dumps(suggest(req['_suggest'],lang)).encode()
 t0=time.perf_counter()
 opts=req.get('opts',[0,0,0,0,0,-1,0,0])
 l,r,variant,voice,stop,wi,pi,sound=opts
 if not all(type(i)==int for i in opts) or not (l==r==0 and variant in range(3) and voice in range(len(packs)+int(lang=='tr')) and stop in range(7**6)):raise ValueError('Geçersiz seçim')
 chat=True
 s=req.get('text','')
 if type(s)!=str or len(s)>1200:raise ValueError('Metin sınırı')
 lex=req.get('lex',{})
 if not isinstance(lex,dict) or len(lex)>144 or any(len(k)>50 or not isinstance(v,str) or len(v)>80 for k,v in lex.items()):raise ValueError('Sözlük sınırı')
 options=dict(quote=req.get('quote','literal'),numbers=req.get('numbers','auto'),lex=lex)
 asides=[]
 detect=lang=='en' and (req.get('preview') or isinstance(req.get('design'),dict) and
         any(req['design'].get(k) for k in ('asideGap','asideTone','asideVowel','asideVowelMax','asidePitch','asidePitchMax')))
 if lang=='tr':spoken,words,notes,norm,g2p=turkish.compile_tr(s,base=engine=='kokoro',**options)
 else:spoken,words,notes,norm,g2p=compile_text(s,asides=asides if detect else None,**options)
 events=[]
 for w in words:
  name=''.join(x[0] for x in w);ph=w[0][1]
  events.append([name,0,0,0,0,int('ˈ' in ph),None,'',0,'',ph])
 # Preserve dedicated number-series spacing when a digit expands to several words.
 cursor=0
 for series in re.finditer(r'(?<![0-9])(?:[0-9]+,\s+){2,}[0-9]+',s):
  # Map through the normalized text. Colons, quotations and phrasing can add commas.
  phrase=turkish.normalize_tr(series[0],'plain',options['numbers'],[]) if lang=='tr' else normalize(series[0],numbers=options['numbers'])[0]
  at=spoken.find(phrase,cursor)
  if at<0:continue
  cursor=at+len(phrase)
  start=spoken[:at].count(',')
  commas=[a for a in events if a[0].endswith(',')]
  for a in commas[start:start+series[0].count(',')]:a[9]='sayı'
 ps=' '.join(''.join(x[1] for x in w) for w in words)
 if not ps:raise ValueError('Okunacak ses bulunamadı')
 if any(c not in vocab for c in ps):raise ValueError('Kokoro alfabesinde yok · '+''.join(sorted(set(ps)-vocab)))
 if req.get('preview') and chat:return json.dumps(dict(language=lang,engine=engine,text=spoken,phonemes=ps,notes=notes,normalize=norm,g2p=g2p)).encode()
 if len(ps)>490:raise ValueError('490 fonem işaretini aşıyor. Daha kısa bir bölüm seç.')
 started=time.perf_counter()
 core=engine.split('-')[0]
 model=load_model(core)
 if any(c not in model.vocab for c in ps):raise ValueError('Desteklenmeyen fonem · '+''.join(sorted(set(ps)-set(model.vocab))))
 bank=packs
 if lang=='tr':
  if nisan is None:
   nisan=torch.load(kikiri/'nisan_stage2_epoch7.pt',weights_only=True,map_location='cpu')
   if nisan.shape!=packs[0].shape or not torch.isfinite(nisan).all():raise ValueError('Nisan voice data')
  bank=packs+[nisan]
  if engine=='kikiri-nisan':bank=[nisan]*len(bank)
 pack=bank[voice];ref=pack[min(len(pack)-1,[len(ps)-1,48,240][variant])]
 seed=45
 if req.get("stream") and not req.get("design"):
  import secrets
  seed=secrets.randbits(31)
  # Keep the length-conditioned voice near the native reference.
  i=min(len(pack)-1,len(ps)-1)
  j=max(0,min(len(pack)-1,i+secrets.randbelow(17)-8))
  ref=.88*pack[i]+.12*pack[j]
 torch.manual_seed(seed)
 t1=time.perf_counter()
 trace=None;controls=None
 if req.get('design'):
  controls=anatomy.config(req['design'])
  if lang=='tr' and len(controls.get('weights',[]))==len(packs):
   controls['weights']=[*controls['weights'],0]
  if engine!='kikiri':
   controls['trDecoder']=controls['trShift']=controls['trRhythm']=0
  if controls['trRhythm']:
   # The first half is the timbre vector. Never change it with a rhythm control.
   ref=ref.clone()
   ref[:,128:]=ref[:,128:].lerp(nisan[len(ps)-1,:,128:],controls['trRhythm']/100)
  seed=controls['seed']
  if not req.get('paragraphEnd'):controls['paragraph']=0
  nums={i for i,w in enumerate([a for a in events if a[0].endswith(',')]) if w[9]=='sayı'}
  limits={v.start()+1 for i,v in enumerate(re.finditer(',',ps)) if i in nums}
  if asides:
   commas=[v.start()+1 for v in re.finditer(',',ps)]
   controls['asides']=[(commas[i],commas[i+1],name) for i,name in asides if i+1<len(commas)]
  x,duration,freq,trace=anatomy.synth(model,ps,ref,bank,controls,limits,req.get('trace'),decoder=voice_decoder(model,controls['trDecoder']))
 else:
  o=model(ps,ref,return_output=True)
  x,duration,freq=o.audio.numpy(),o.pred_dur.numpy(),f
 t2=time.perf_counter()
 key='onyx00' if voice in (1,3,5,8,10,13) else 'take'
 arr,aligned=render_audio(x,duration,freq,ps,sum(words,[]),key,controls,trace)
 t3=time.perf_counter()
 if not np.isfinite(arr).all():raise ValueError('Ses üretimi sonlu değil')
 if len(events)!=len(aligned):raise ValueError('Kelime sınırı eşleşmedi')
 for idx,(w,(_,ph)) in enumerate(zip(events,aligned)):
  w[10:]=[words[idx][0][1]]
  if w[0][-1] in marks and words[idx][-1][1] in marks:w[0]=w[0][:-1]+words[idx][-1][1]
  w[1],w[2],w[6]=ph[0][1],ph[-1][2],None
  if chat and len(w[0].strip(marks))>=3 and (lang=='tr' or w[0].lower().strip(marks) not in ('the','and','you','she','her','its','for','his','was','are','with','from','one')):
   seq=[p[0].strip('ˈˌ') for p in ph];v=next((i for i,c in enumerate(seq) if c and c[0] in 'aæeoɐəʌɪɔiʊuɛɜɑɯøyœɨ'),-1)
   if v==0 or v==1 and seq[0] in 'lmnɹwjɾr':
    if ph[v][2]-w[1]>=75 and ph[v][2]-ph[v][1]>=45:w[3]=2-v
  if w[3]:
   n=int(w[3]==1);w[7]=''.join(t[0].strip('ˈˌ') for t in ph[:n+1])
   w[4]=min(200,ph[n][2]-w[1]);w[8]=ph[n][1]-w[1]
 for j,w in enumerate(events):
  if w[0].endswith(('.','!','?')):
   t=w[2] if j+1==len(events) else events[j+1][1];w[6]=[t,t,j+1,w[1]]

 if req.get('v14'):
  events[0].append(dict(language=lang,engine=engine,trace=trace if req.get("trace") else None,seed=seed,norm=norm,g2p=g2p,render=round(1000*(time.perf_counter()-started)),phonemes=ps,spoken=spoken))
 for w,(_,ph) in zip(events,aligned):
  if len(w)==11:w.append(None)
  w.append(info(w,ph,arr[:,0],lang))
 if '_speech' in req:
  t4=time.perf_counter()
  pcm=np.clip(np.rint(arr*32768),-32768,32767).astype('<i2').tobytes()
  data=json.dumps([events,req['_speech']]).encode()+b'\n'+pcm
  result=postprocess(data)
  t5=time.perf_counter()
  ts=[t0,started,t1,t2,t3,t4,t5]
  stats={k:round((b-a)*1000,2) for k,a,b in zip(['text','load','kokoro','machine','align','effects'],ts,ts[1:])}
  stats.update(language=lang,engine=engine,device=str(model.device),frames=len(result)//2)
  return json.dumps(stats).encode()+b'\n'+result
 b=io.BytesIO();sf.write(b,arr,24000,format='FLAC')
 meta=json.dumps(events).encode()
 return struct.pack('<I',len(meta))+meta+b.getvalue()
if __name__=='__main__':
 while select.select([sys.stdin],[],[],360)[0]:
  line=sys.stdin.buffer.readline()
  if not line:break
  try:body=run(json.loads(line));code=200
  except ValueError as e:body=str(e).encode();code=422
  except Exception:traceback.print_exc();body=b'Synthesis failed';code=500
  out.write(struct.pack('!II',code,len(body))+body);out.flush()

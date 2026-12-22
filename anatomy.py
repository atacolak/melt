"""MELT · model controls. Identical tokenization and clocks to the installed KModel."""
import math,hashlib
import numpy as np
import torch
from scipy.ndimage import gaussian_filter1d

# Parameters also drive the browser's reset positions.
bounds={
 'asideGap':(-100,250,0),'asideTone':(-6,6,0),
 'questionScope':(0,4,0),'questionShape':(0,2,0),'questionLift':(0,9,4),'questionChance':(0,100,100),'questionMs':(75,550,250),
 'naturalEnd':(0,1,0),'quietMs':(0,800,0),'wordTime':(50,800,100),
 'limitPitch':(0,1,0),'pitchCeiling':(75,490,230),
 'trShift':(-12,12,0),'trRhythm':(0,100,0),'trDecoder':(0,2,0),
 'center':(75,320,165),'scope':(0,5,0),'jump':(-8,8,-4),'jumpMax':(-8,8,-4),'stepChance':(0,100,100),'stepSeed':(0,2147483647,0),'carry':(0,100,0),'vClass':(0,4,0),'breath':(0,100,0),'follow':(0,100,0),'span':(0,155,100),
 'inertia':(0,260,0),'up':(0,150,0),'down':(0,150,0),'stairs':(0,600,0),
 'hyst':(0,300,0),'overshoot':(0,60,0),'release':(0,500,0),'drift':(0,250,0),
 'paragraph':(-100,400,0),'listGap':(-100,250,0),'phrase':(-100,250,0),'comma':(-100,250,0),'lengthen':(-60,180,0),
 'ending':(-7,7,0),'reset':(-7,7,0),'rate':(70,135,100),'vowel':(-60,200,0),
 'n':(0,100,100),'detail':(0,100,100),'memory':(0,130,0),
 'other':(0,5,1),'blend':(0,100,0),'third':(0,5,4),'color':(0,100,0),
 'trimTail':(0,1,0),'landing':(0,100,0),'autoOsc':(0,1,0),'oscLow':(1,520,100),'oscHigh':(1,520,220),
 'oscRatio':(50,200,100),'oscChance':(0,100,100),'oscSeed':(0,2147483647,0),
 'oscEarly':(-250,250,0),'oscLate':(-250,250,0),'oscMin':(-12,12,0),'oscMax':(-12,12,0),'oscHold':(0,300,0),
 'pull':(0,100,17),'root':(75,320,165),'noise':(0,100,0),'jitter':(0,100,0),
 'tilt':(-10,10,0),'partials':(1,52,52),'env':(0,100,100),'bypass':(0,100,100),
 'mode':(0,8,0),'amount':(0,100,100),'where':(0,100,28),'lock':(25,1400,250),
 'recover':(0,700,125),'until':(0,2,0),'lag':(25,550,100),'repeat':(1,4,2),
 'delay':(80,1400,380),'ghost':(0,80,32),'seed':(0,2147483647,32)}
vowel_ranges=('vowel','commaVowel','endVowel','listVowel','asideVowel')
gap_ranges=('commaTime','sentenceTime','numberTime','paragraphTime')
for k in gap_ranges:bounds[k]=bounds[k+'Max']=(0,300,100)
bounds['tailRatio']=(0,100,0)
for k in vowel_ranges+('asidePitch',):
 bounds[k]=bounds[k+'Max']=(-6,6,0) if k=='asidePitch' else (-60,200,0)
def config(raw):
 if not isinstance(raw,dict):raise ValueError('Geçersiz ses tasarımı')
 out={}
 for k,(lo,hi,v) in bounds.items():
  x=raw.get(k,v)
  if type(x) not in (int,float) or not lo<=x<=hi:raise ValueError('Aralık dışı · '+k)
  out[k]=float(x) if k=='detail' else int(x)
 for key in vowel_ranges+gap_ranges+('asidePitch',):
  high=key+'Max'
  if high not in raw:out[high]=out[key]
  if out[key]>out[high]:out[key],out[high]=out[high],out[key]
 for k,lo,hi in [('identityEnd',0,130),('pitchEnd',-12,12),('levelEnd',-24,6)]:
  if k in raw:
   if type(raw[k])!=int or not lo<=raw[k]<=hi:raise ValueError('Invalid automation endpoint '+k)
   out[k]=raw[k]
 if 'rhythmPrint' in raw:
  v=raw['rhythmPrint'];w=raw.get('rhythmAmount',100)
  if not isinstance(v,list) or len(v)!=128 or not all(type(x) in (int,float) and -5<=x<=5 for x in v) or type(w)!=int or not 0<=w<=100:
   raise ValueError('Invalid rhythm vector')
  out.update(rhythmPrint=v,rhythmAmount=w)
 if 'phoneClock' in raw:
  a=raw['phoneClock']
  if not isinstance(a,dict) or len(a)>20 or not all(isinstance(k,str) and 1<=len(k)<=490 and isinstance(v,list) and len(v)==len(k)+2 and all(type(t)==int and 1<=t<=400 for t in v) and sum(v)<=2350 for k,v in a.items()):
   raise ValueError('Invalid phoneme timings')
  out['phoneClock']=a
 if 'voicePrint' in raw:
  v=raw['voicePrint'];amount=raw.get('identity',100)
  if type(v)!=list or len(v)!=128 or any(type(x) not in (float,int) or not -3<=x<=3 for x in v) or type(amount)!=int or not 0<=amount<=130:
   raise ValueError('Invalid decoder style')
  out.update(voicePrint=v,identity=amount)
 if 'acoustics' in raw:
  a=raw['acoustics']
  bounds_fx={'early':(0,60),'reflectionMs':(18,400),'slap':(0,55),'slapMs':(45,550),'space':(0,145),'dynamics':(-40,70),'decayMs':(110,2600),'formant':(85,115)}
  if type(a)==dict:a={'dynamics':0,**a}
  if type(a)!=dict or any(type(a.get(k))!=int or not lo<=a[k]<=hi for k,(lo,hi) in bounds_fx.items()):
   raise ValueError('Invalid acoustic controls')
  if type(a.get('eq'))!=list or len(a['eq'])!=7 or any(type(x)!=int or not -12<=x<=12 for x in a['eq']):raise ValueError('Invalid EQ')
  curve=a.get('response',[0]*25)
  if type(curve)!=list or len(curve)!=25 or any(type(x) not in (int,float) or not -45<=x<=12 for x in curve):raise ValueError('Invalid response')
  out['acoustics']={**{k:a[k] for k in bounds_fx},'eq':a['eq'],'response':curve}
 if 'weights' in raw:
  weights=raw['weights']
  if type(weights)!=list or not weights or any(type(x) not in (float,int) or not 0<=x<=10000 for x in weights) or not sum(weights):
   raise ValueError('Geçersiz tını ağırlıkları')
  out['weights']=weights
 if 'jumpMax' not in raw:out['jumpMax']=out['jump']
 if out['jump']>out['jumpMax']:out['jump'],out['jumpMax']=out['jumpMax'],out['jump']
 for lo,hi in [('oscLow','oscHigh'),('oscEarly','oscLate'),('oscMin','oscMax')]:
  if out[lo]>out[hi]:out[lo],out[hi]=out[hi],out[lo]
 return out
def array(t):return t.detach().float().cpu().numpy().flatten()
def tensor(a,ref):return torch.as_tensor(a,dtype=ref.dtype,device=ref.device).view_as(ref)

NUCLEI='aeiouɑæɐəɚɛɜɪɔʊʌɒAIQOWYᵊɯøyœɨ'
def syllables(sym):
 # Approximate syllables from the model's vowel nuclei and onset/stress marks.
 # Kokoro's A/I/O/W/Y occupy a single token. Keep reduced schwas.
 import re
 cuts={0,len(sym)}
 for m in re.finditer(r'[^_ .!?,;:]+',sym):
  a,b=m.span()
  if a>1:cuts.add(a)
  nuclei=[j for j in range(a,b) if sym[j] in NUCLEI]
  for prev,nxt in zip(nuclei,nuclei[1:]):
   cons=[j for j in range(prev+1,nxt) if sym[j] not in 'ˈˌː']
   k=nxt
   if cons:
    k=cons[-1]
    stack=''.join(sym[q] for q in cons)
    if stack.endswith(('stɹ','skɹ','spl','spɹ','skw')):k=cons[-3]
    elif len(stack)>=2 and (stack[-2:] in ('sp','st','sk','sm','sn','sl','sw','θɹ','ʃɹ') or stack[-2] in 'ptkbdɡgfθ' and stack[-1] in 'ɹlwj'):k=cons[-2]
   while k>prev+1 and sym[k-1] in 'ˈˌ':k-=1
   cuts.add(k)
 return sorted(cuts)

def timed_syllables(sym,phones):
 # Use the same cuts as the pitch layer, but measure them on the rendered
 # clock. Stress marks share a row with the following phoneme in render_audio.
 cuts=syllables(sym)
 indexes=[len(sym[:i].replace('ˈ','').replace('ˌ','')) for i in cuts]
 if not phones or indexes[-1]!=len(phones):return []
 out=[]
 for first,last in zip(indexes,indexes[1:]):
  if first==last:continue
  start=phones[first][1]
  label=''.join(p[0].strip('ˈˌ') for p in phones[first:last])
  out.append([label,start-phones[0][1],phones[last-1][2]-start])
 return out

# Ranges are sampled by phoneme position so changing an amount does not
# reshuffle other positions or consume the neural decoder's random stream.
def draw(c,key,sym,token):
 lo,hi=c[key],c[key+'Max']
 if lo==hi:return lo
 ident=f"{c['seed']}|{key}|{token}|{sym}".encode()
 u=int.from_bytes(hashlib.blake2s(ident,digest_size=4).digest(),'little')/2**32
 return round(lo+(hi-lo)*u,2)

def active(c,key):return c[key]!=0 or c[key+'Max']!=0

def timing(sym,d,c,series,events=None,gaps=None):
 orig=d.copy()
 marks=[]; vowels=[]; start=0
 contexts={}
 aside_marks={i for a,b,_ in c.get('asides',()) for i in (a,b)}
 for j,ch in enumerate(sym):
  if ch in NUCLEI:
   vowels.append(j)
  if ch in '.,;:!?':
   comma=ch in ',;:'
   add=c['listGap' if j in series else 'comma' if comma else 'phrase']
   if j in aside_marks and not active(c,'asideVowel'):add+=c['asideGap']
   if c['paragraph'] and j==len(sym)-2:add+=c['paragraph']
   # A punctuation token often lasts a single tick. Include only its
   # adjacent separator, never the next phoneme or a word's final vowel.
   key='numberTime' if j in series else 'commaTime' if comma else 'sentenceTime'
   if j==len(sym)-2:
    if c.get('paragraphEnd') and (c['paragraphTime'],c['paragraphTimeMax'])!=(100,100):key='paragraphTime'
    elif c['naturalEnd']:key='naturalEnd'
   stop=j+1+int(sym[j+1:j+2]==' ')
   ticks=int(orig[j:stop].sum())
   scale=100 if key=='naturalEnd' else draw(c,key,sym,j)
   if key=='naturalEnd':pass
   elif (c[key],c[key+'Max'])!=(100,100):
    total=max(stop-j,round(ticks*scale/100))
    if stop==j+2:
     d[j]=min(total-1,max(1,round(total*int(orig[j])/ticks)))
     d[j+1]=total-d[j]
    else:d[j]=total
   else:
    # Read older profiles with millisecond adjustments until edited.
    d[j]=max(1,d[j]+round(add/25))
   if gaps is not None:
    gaps.append([j,ch,key,scale,ticks*25,int(d[j:stop].sum())*25])
   v=next((i for i in reversed(vowels) if i>=start),None)
   if v is not None:
    key='commaVowel' if comma else 'endVowel'
    if j in series and active(c,'listVowel'):key='listVowel'
    if j in aside_marks and active(c,'asideVowel'):key='asideVowel'
    if active(c,key):contexts[v]=key
    elif c['lengthen']:d[v]=max(1,round(d[v]*(1+c['lengthen']/100)))
   marks.append((j,v));start=j+1
 if c['rate']!=100:
  for i,ch in enumerate(sym):
   if ch not in '.,;:!?_':d[i]=max(1,round(d[i]*100/c['rate']))
 if c.get('wordTime',100)!=100:
  for i,ch in enumerate(sym):
   if ch==' ' and i and sym[i-1] not in '.,;:!?_':
    d[i]=max(1,round(d[i]*c['wordTime']/100))
 if not vowels:vowels=[int(len(d)//2)]
 # A relative place in the reading, snapped to a nucleus, never a word lookup.
 at=int(d.sum()*c['where']/100)
 offs=np.cumsum(d)-d
 j=min(vowels,key=lambda i:abs(offs[i]-at))
 if c['vClass']:
  import re
  targets=[]
  for word in re.finditer(r'[^_ .!?,;:]+',sym):
   indices=[k for k in vowels if word.start()<=k<word.end()]
   if not indices:continue
   group=c['vClass']
   if group==1:targets.extend(k for k in indices if sym[k-1] in 'ˈˌ')
   if group==2:targets.append(indices[0])
   if group==3:targets.append(indices[-1])
   if group==4:targets.extend(indices)
 else:targets=[j]
 # Each nucleus has one articulation rule. A contextual range replaces
 # the ordinary selection there, avoiding two rounds of vowel stretching.
 rules={k:'vowel' for k in targets if sym[k] in NUCLEI}
 rules.update(contexts)
 for k,key in sorted(rules.items()):
  amount=draw(c,key,sym,k)
  before=int(d[k])
  d[k]=max(1,round(before*(1+amount/100)))
  if events is not None and active(c,key):
   events.append([k,sym[k],key,amount,before*25,int(d[k])*25])
 if c['mode']==1:d[j]+=round(c['lock']/25*c['amount']/100)
 if d.sum()>2350:raise ValueError('Bu ayarda bölüm çok uzadı. Hızı artır veya daha kısa bölüm seç.')
 offsets=np.r_[0,np.cumsum(d)]
 return offsets,j,[(i,int((d[i]-orig[i])*25)) for i,_ in marks],orig

def accents(sym,off):
 # Split only a word with a pretonic syllable. The stressed vowel's
 # onset is the hinge. The rest of that word stays on one plateau.
 import re
 boundaries=syllables(sym)
 for word in re.finditer(r'[^_ .!?,;:]+',sym):
  a,b=word.span()
  stress=sym.find('ˈ',a,b)
  if stress<0 or not any(v in NUCLEI for v in sym[a:stress]):continue
  vowel=next((j for j in range(stress,b) if sym[j] in NUCLEI),None)
  if vowel is None:continue
  pivot=max(j for j in boundaries if j<=vowel)
  if a<pivot<b:yield int(off[a]*2),int(off[pivot]*2),int(off[b]*2)

def closing_words(sym,off):
 # Strong declarative stops only. A cropped chunk need not end a sentence.
 import re
 for m in re.finditer(r'[^_ .!?,;:]+(?= *[.!])',sym):
  yield int(off[m.start()]*2),int(off[m.end()]*2)

def questions(sym,off,source,c):
 # Punctuation selects a clause. Its final word and voiced frames locate
 # the gesture, even when the vowel token includes a long silent release.
 import re
 scope=c['questionScope']
 if not scope or not c['questionLift'] or not c['questionChance']:return
 for m in re.finditer(r'[^.!?]+(?=\?)',sym):
  if scope==4 and m.end() not in c.get('polarMarks',()):continue
  comma=',' in m.group()
  if scope==2 and not comma or scope==3 and comma:continue
  word=re.search(r'[^_ ,;:]+(?=[ ,;:]*$)',m.group())
  if not word:continue
  token=m.start()+word.start()
  draw=hashlib.blake2s(f"question|{c['seed']}|{m.end()}|{sym}".encode(),digest_size=4).digest()
  if int.from_bytes(draw,'little')/2**32>=c['questionChance']/100:continue
  a=2*int(off[token]);b=2*int(off[m.end()])
  voiced=np.flatnonzero(source[a:b]>55)+a
  if not len(voiced):continue
  start=voiced[-1]+1-round(c['questionMs']*.08)
  idx=voiced[voiced>=start]
  if len(idx)<3:
   # A short final word can contain only one or two voiced frames. Let
   # the rise begin on the preceding syllable within the same clause.
   clause=max(m.group().rfind(ch) for ch in ',;:')+1
   first=max(start,2*int(off[m.start()+clause]))
   idx=np.flatnonzero(source[first:voiced[-1]+1]>55)+first
   if len(idx)<3:continue
  # Time within voiced speech, so a stop consonant cannot absorb the rise.
  t=np.linspace(0,1,len(idx))
  smooth=lambda x:x*x*(3-2*x)
  shape=c['questionShape']
  if shape==1:curve=smooth(np.clip((t-.42)/.16,0,1))
  elif shape==2:curve=np.where(t<.55,smooth(np.minimum(t/.55,1)),1-.85*smooth(np.clip((t-.55)/.45,0,1)))
  else:curve=smooth(np.minimum(t/.88,1))
  yield idx,2**(c['questionLift']*curve/12),comma

def contour(sym,off,source,c,stats=None):
 voiced=source>55
 if not voiced.any():
  if stats is not None:stats.update(groups=[],steps=[],eligible=0,landings=[],target=source.round(1).tolist())
  return source.copy()
 st=lambda x:12*np.log2(x)
 x=st(np.maximum(source,55));center=st(c['center']);out=source.copy()
 marks=[i for i,ch in enumerate(sym) if ch in '.,!?;:']
 seps=['','.!?','.!?,;:','.!?,;: ','','.!?,;: '][c['scope']]
 cuts=[0]+[int(off[i+1]*2) for i in marks if sym[i] in seps]+[len(x)]
 if c['scope'] in (3,5):cuts=sorted(set(cuts+[int(off[i+1]*2) for i,ch in enumerate(sym) if ch==' ']))
 if c['scope']==4:cuts=[int(off[i]*2) for i in syllables(sym)]
 target_hz=source.copy()
 groups=[]
 pivots={};eligible=0
 if c['scope']==5:
  loJump,hiJump=c['jump'],c['jumpMax']
  # Use token positions rather than timestamps. Speed edits and chance
  # edits must not reshuffle the other draws or touch the decoder RNG.
  for n,(a,p,b) in enumerate(accents(sym,off)):
   if voiced[a:p].sum()<3 or voiced[p:b].sum()<3:continue
   eligible+=1
   token=int(np.searchsorted(off,p//2))
   identity=f"{c['stepSeed']}|{token}|{sym}"
   bits=hashlib.blake2s(identity.encode(),digest_size=8).digest()
   gate=int.from_bytes(bits[:4],'little')/2**32
   size=int.from_bytes(bits[4:],'little')/2**32
   if gate>=c['stepChance']/100:continue
   jump=loJump+(hiJump-loJump)*size
   if jump:pivots[p]=(a,b,jump)
 changes=[]
 y=anchor=None;velocity=0.;prior=-99
 for lo,hi in zip(cuts,cuts[1:]):
  ix=np.flatnonzero(voiced[lo:hi])+lo
  if not len(ix):continue
  local=center+(np.median(x[ix])-center)*c['follow']/100
  # Keep the original word centre (in semitones) and distribute the
  # interval around it. No interpolation across the actual syllable cut.
  pivot=next((k for k in pivots if lo<k<hi),None)
  delta=0
  if pivot is not None:
   before=ix[ix<pivot];after=ix[ix>=pivot]
   delta=-pivots[pivot][2]
   local+=delta*len(after)/len(ix)
   changes.append([int(before[-1]),int(after[0]),*pivots[pivot][:2],round(-delta,2)])
  groups.append([lo,pivot or hi,round(float(2**(local/12)),1)])
  anchor=None
  if not c['carry']:y=None;velocity=0.;prior=-99
  for i in ix:
   if pivot is not None and i==after[0]:
    local-=delta
    groups.append([pivot,hi,round(float(2**(local/12)),1)])
    y=anchor=None;velocity=0.;prior=-99
   target=local+(x[i]-local)*c['span']/100+c['drift']*.01*math.sin(2*math.pi*i/310)
   target_hz[i]=2**(target/12)
   step=c['stairs']*.01
   if anchor is None or abs(target-anchor)>step/2+c['hyst']*.01:
    anchor=local+step*round((target-local)/step) if step else target
   if y is None or i-prior>24:y=anchor;velocity=0.
   elif i==ix[0]:
    y=anchor+(y-anchor)*c['carry']/100
    velocity*=c['carry']/100
   prior=i
   tau=c['inertia']+(c['release'] if abs(anchor-local)<abs(y-local) else 0)
   alpha=1-math.exp(-12.5/max(.01,tau))
   velocity=(anchor-y)*alpha + velocity*(c['overshoot']/100)
   rate=c['up'] if velocity>0 else c['down']
   if rate:velocity=max(-rate/80,min(rate/80,velocity))
   y=min(st(490),max(st(65),y+velocity))
   out[i]=2**(y/12)
 if not any(c[k] for k in ('drift','inertia','release','stairs','hyst','overshoot','up','down')) and c['span']==100:out=source.copy()
 # Work in semitones before the decoder. Preserve unvoiced frames, timing,
 # and every other draw. Do not let the sampled step bias the anchor.
 landings=[]
 wet=c['landing']/100
 if wet:
  for a,b in closing_words(sym,off):
   idx=np.flatnonzero(voiced[a:b])+a
   if len(idx)<3:continue
   ref=center+(np.median(st(source[idx]))-center)*c['follow']/100
   ref=np.clip(ref,st(65),st(490))
   def settle(hz):return 2**(((1-wet)*st(hz)+wet*ref)/12)
   before=out[idx].copy()
   out[idx]=settle(out[idx]);target_hz[idx]=settle(target_hz[idx])
   landings.append([a,b,round(float(2**(ref/12)),1),round(float(np.ptp(st(before))),2),round(float(np.ptp(st(out[idx]))),2)])
   parts=[]
   for l,h,v in groups:
    if h<=a or b<=l:parts.append([l,h,v]);continue
    if l<a:parts.append([l,a,v])
    parts.append([max(l,a),min(h,b),round(float(settle(v)),1)])
    if h>b:parts.append([b,h,v])
   groups=parts
   changes=[s if s[2]!=a else s[:4]+[round(s[4]*(1-wet),2)] for s in changes if s[2]!=a or wet<1]
 # The insert is independent of the ordinary word pitch range. Do not
 # shift the surrounding clause or assign a pitch to an unvoiced stop.
 asides=[]
 for left,right,label in c.get('asides',()):
  a,b=int(off[left+1]*2),int(off[right]*2)
  idx=np.flatnonzero(voiced[a:b])+a
  if not len(idx):continue
  shift=draw(c,'asidePitch',sym,left) if active(c,'asidePitch') else c['asideTone']
  if shift:
   out[idx]=np.minimum(490,out[idx]*2**(shift/12))
   target_hz[idx]=out[idx]
  asides.append([a,b,label,shift])
 if stats is not None:stats['asides']=asides
 # A question is an explicit final pitch gesture, independent of the
 # normal span, word steps and pause controls. The limiter still runs last.
 gestures=[]
 for idx,ratio,comma in questions(sym,off,source,c):
  out[idx]=np.minimum(490,out[idx[0]]*ratio)
  target_hz[idx]=out[idx]
  gestures.append([int(idx[0]),int(idx[-1])+1,comma])
 # Shape the last / first voiced run after pitch flattening and note
 # quantisation. The predicted vowel token may end well after actual voicing.
 boundary=[]
 if c['ending'] or c['reset']:
  delta=np.zeros_like(out)
  for n,j in enumerate(marks):
   lo=marks[n-1]+1 if n else 1
   hi=marks[n+1] if n+1<len(marks) else len(sym)-1
   for key,left,right in [('ending',lo,j),('reset',j+1,hi)]:
    if not c[key] or left>=right:continue
    a,b=2*int(off[left]),2*int(off[right])
    idx=np.flatnonzero(voiced[a:b])+a
    if not len(idx):continue
    if key=='ending':idx=idx[::-1]
    idx=idx[np.abs(idx-idx[0])<24]
    # Stop before a separate voiced island across a long silence.
    breaks=np.flatnonzero(np.abs(np.diff(idx))>6)
    if len(breaks):idx=idx[:breaks[0]+1]
    if len(idx)<2:continue
    t=np.linspace(1,0,len(idx))
    delta[idx]+=c[key]*t*t*(3-2*t)
    boundary.append([int(idx.min()),int(idx.max())+1,key,c[key]])
  if boundary:
   ids=np.flatnonzero(delta)
   prior=out[ids].copy()
   out[ids]=np.clip(prior*np.exp2(delta[ids]/12),56,490)
   target_hz[ids]=out[ids]
   if stats is not None:
    stats['boundaryPitch']=boundary
    stats['boundaryBase']=[ids.tolist(),prior.tolist()]
 if stats is not None:stats.update(questions=gestures,groups=groups,steps=changes,eligible=eligible,landings=landings,target=target_hz.round(1).tolist())
 return out

def glitch(sym,off,j,c,F,A):
 # Time never rewinds. Each register can stick while its peers advance.
 k=c['mode'];start=int(off[j]);size=A.shape[-1]
 end=start+max(1,round(c['lock']/25))
 if c['until']:
  marks='.,;:?!' if c['until']==1 else '.?!'
  end=next((int(off[q]) for q in range(j+1,len(sym)) if sym[q] in marks),size)
 end=min(size,max(start+1,end))
 if k==1:end=int(off[j+1])
 recovery=round(c['recover']/25) if k in [2,3,4,5,6] else 0
 stop=min(size,end+recovery)
 lag=max(1,round(c['lag']/25))
 if k in [2,3,4,5]:
  mul=2 if k in (2,3) else 1
  ii=np.arange(start*mul,stop*mul)
  weights=np.minimum(1,(stop*mul-ii)/max(1,(stop-end)*mul))*c['amount']*.01
  back=max(0,start-lag)*mul
  if k in (2,4):ids=np.full(len(ii),start*mul)
  else:ids=back+(ii-start*mul)%max(1,start*mul-back)
  if mul==2:
   voiced=np.flatnonzero(F>55)
   if len(voiced):
    near=np.interp(ids,voiced,F[voiced])
    F[ii]=np.where(F[ii]>55,F[ii]+weights*(near-F[ii]),F[ii])
  else:
   a=A[...,ii];A[...,ii]=a+(A[...,ids]-a)*torch.as_tensor(weights,dtype=A.dtype,device=A.device)
 return dict(start=start*25,end=end*25,stop=stop*25,mode=k,token=sym[j],duration=int((off[j+1]-start)*25))

@torch.inference_mode()
def synth(model,ps,ref,packs,c,series,inspect=False,decoder=None):
 if decoder is None:decoder=model.decoder
 ids=torch.tensor([[0]+[model.vocab[ch] for ch in ps]+[0]],device=model.device)
 lens=torch.tensor([ids.size(1)],device=model.device);mask=torch.zeros_like(ids,dtype=torch.bool)
 h=model.bert_encoder(model.bert(ids,attention_mask=(~mask).int())).transpose(-1,-2)
 style=ref[:,128:].to(model.device)
 if c.get('rhythmAmount'):
  style=style.lerp(tensor(c['rhythmPrint'],style),c['rhythmAmount']*.01)
 d=model.predictor.text_encoder(h,style,lens,mask)
 z,_=model.predictor.lstm(d)
 dur=torch.sigmoid(model.predictor.duration_proj(z)).sum(-1).round().clamp(min=1).long().flatten().cpu().numpy()
 sym='_'+ps+'_'
 vowels=[] if inspect else None
 gaps=[] if inspect else None
 off,j,marks,orig=timing(sym,dur,c,series,vowels,gaps)
 if ps in c.get('phoneClock',{}):
  dur[:]=c['phoneClock'][ps]
  off=np.r_[0,dur.cumsum()]
  marks=[(i,int((dur[i]-orig[i])*25)) for i,_ in marks]
  for e in vowels or []:e[-1]=int(dur[e[0]])*25
  for e in gaps or []:e[-1]=int(dur[e[0]:e[0]+1+int(sym[e[0]+1:e[0]+2]==' ')].sum())*25
 if gaps:
  for e in gaps:e[0]=int(off[e[0]])*2
 if vowels:
  for e in vowels:e[0]=int(off[e[0]])*2
 index=torch.as_tensor(np.repeat(np.arange(len(sym)),dur),device=model.device)
 en=d.transpose(-1,-2).index_select(2,index)
 f,n=model.predictor.F0Ntrain(en,style)
 A=model.text_encoder(ids,lens,mask).index_select(2,index)
 F=array(f);N=array(n)
 base=F.copy()
 if c['trShift']:
  F=F.copy()
  F[F>55]*=2**(c['trShift']/12)
 stats={};F=contour(sym,off,F,c,stats if inspect or c['autoOsc'] or c['questionScope'] else None)
 def movement(v):
  return array(torch.diff(v,dim=2,prepend=v[:,:,:1]).square().mean(1).sqrt()).round(4).tolist()
 a0=movement(A) if inspect else None
 if c['detail']!=100:A=A.mean(2,keepdim=True)+(A-A.mean(2,keepdim=True))*c['detail']*.01
 if c['memory']:
  v=gaussian_filter1d(A[0].cpu().numpy(),c['memory']/25,axis=-1)
  A=tensor(v,A)
 e=glitch(sym,off,j,c,F,A)
 if c.get('pitchEnd'):
  lo,hi=0,len(F)
  if 'rampTokens' in c:
   a,b=c['rampTokens']
   lo,hi=int(off[a]*2),int(off[b]*2)
  curve=np.ones(len(F))
  curve[lo:hi]=np.exp2(np.linspace(0,c['pitchEnd']/12,hi-lo))
  F=np.where(F>55,F*curve,F)
 # The final F0 control is clamped only after all pitch and movement edits.
 # Preserve the uncapped curve for the independent oscillator and UI.
 if c['limitPitch']:
  stats['preLimit']=F.tolist()
  F=np.minimum(F,c['pitchCeiling'])
 if c['n']!=100:n=n.mean()+(n-n.mean())*c['n']*.01
 ft=tensor(F,f)
 r=ref[:,:128].to(model.device)
 if 'weights' in c:
  # Style comes from the rhythm donor above. Only the decoder vector is mixed.
  weights=c['weights']
  if len(weights)!=len(packs):raise ValueError('Ses listesi eşleşmedi')
  total=sum(weights)
  r=sum(pack[min(len(pack)-1,len(ps)-1)][:,:128]*(w/total) for pack,w in zip(packs,weights) if w).to(model.device)
 else:
  # Existing studio profiles use two sequential interpolations.
  for key,amount in [('other','blend'),('third','color')]:
   if c[amount]:
    pack=packs[c[key]]
    r=r.lerp(pack[min(len(pack)-1,len(ps)-1)][:,:128].to(r.device),c[amount]*.01)
 donor=r
 if c.get('identity'):
  r=r.lerp(tensor(c['voicePrint'],r),c['identity']/100)
 torch.manual_seed(c['seed'])
 x=array(decoder(A,ft,n,r))
 if 'voicePrint' in c and c.get('identityEnd',c['identity'])!=c['identity']:
  # Shared excitation keeps both renders in phase. Crossfade over this take.
  end=donor.lerp(tensor(c['voicePrint'],r),c['identityEnd']/100)
  torch.manual_seed(c['seed'])
  y=array(decoder(A,ft,n,end))
  x=x+(y-x)*np.linspace(0,1,len(x),dtype=x.dtype)
 if c['mode']==8 and c['amount'] and c['ghost']:
  # A second decoder pass through a replayed latent segment. No PCM loop.
  echo=A.clone()
  first=int(off[j]);last=e['end']//25
  delay=round(c['delay']/25);where=first+delay
  count=min(last-first,A.size(-1)-where)
  if count<=0:e['miss']=True
  else:
   echo[...,where:where+count]=A[...,first:first+count]
   t0=max(0,where*600);t1=t0+count*600
   torch.manual_seed(c['seed'])
   layer=array(decoder(echo,ft,n,r))[t0:t1]
   edge=np.arange(len(layer));win=np.minimum(1,np.minimum(edge,len(layer)-1-edge)/300)
   x[t0:t1]+=layer*win*c['ghost']*.01*c['amount']*.01
   e['ghost']=[t0/24,t1/24]
 out=dict(**stats,vowels=vowels,gaps=gaps,asr0=a0,asr=movement(A) if inspect else None,base=base.round(1).tolist(),f=F.round(1).tolist(),n=array(n).round(2).tolist(),before=N.round(2).tolist(),
          raw=orig.tolist(),ticks=dur.tolist(),event=e,breaks=marks)
 last=len(sym.rstrip(' .,:;!?_ː'))-1
 if last>0 and sym[last] in NUCLEI and dur[last]>orig[last]:
  out['openVowel']=last
 return x,dur,F,out

from functools import lru_cache
from scipy import fft as sp_fft
import numpy as np, scipy.signal as ss, soundfile as sf, json
from scipy.ndimage import gaussian_filter1d as sm
from pathlib import Path
import sys,hashlib
def track_notes(hz,mask,cuts,ps,c):
 # Work on the 80 Hz oscillator control only. Neither phonemes nor the
 # voicing/envelope clock may be shifted, gated or resampled here.
 if c['oscRatio']==100 and not any(c[k] for k in ('oscMin','oscMax','oscEarly','oscLate','oscHold')):return hz
 frames=np.arange(len(hz))
 tone=np.log2(hz.astype(float))+np.log2(c['oscRatio']/100)
 offsets=[];centers=[]
 for idx,(start,end) in enumerate(zip(cuts,cuts[1:])):
  if not mask[start:end].any():continue
  ident=f"{c['oscSeed']}|{idx}|{ps}".encode()
  bits=hashlib.blake2s(ident,digest_size=12).digest()
  gate,step,delay=[int.from_bytes(bits[k:k+4],'little')/2**32 for k in (0,4,8)]
  shift=0.
  if gate<c['oscChance']/100:
   tone[start:end]+=(c['oscMin']+(c['oscMax']-c['oscMin'])*step)/12
   shift=(c['oscEarly']+(c['oscLate']-c['oscEarly'])*delay)*.08
  centers.append((start+end-1)*.5);offsets.append(shift)
 if any(offsets):
  # A constant offset is exact. A variable offset is interpolated between
  # local centres. Limit the slew so time cannot run backwards on short words.
  lag=np.interp(frames,centers,offsets)
  for i in range(1,len(lag)):
   lag[i]=max(lag[i-1]-.9,min(lag[i-1]+.9,lag[i]))
  tone=np.interp(frames-lag,frames[mask],tone[mask])
 if c['oscHold']:
  # Sample and hold resets after unvoiced gaps. It never mutes a word.
  length=max(1,round(c['oscHold']*.08))
  start=np.maximum.accumulate(np.where(mask,0,frames+1))
  ids=frames[mask]
  tone[ids]=tone[ids-(ids-start[mask])%length]
 return np.exp2(tone)
# Identical centred Hann STFT for all carriers. Keep samples contiguous
# along the FFT axis. Each of the eight overlap groups has disjoint rows.
window=ss.windows.hann(960,sym=False).astype(np.float32)
def analysis(x):
 a=np.asarray(x,dtype=np.float32)
 padded=np.pad(a,(480,480+(-len(a))%120))
 rows=np.lib.stride_tricks.sliding_window_view(padded,960)[::120]
 bins=sp_fft.rfft(rows*window)
 bins/=480
 return bins.T

def inverse(z):
 frames=sp_fft.irfft(z.T)*480
 frames*=window
 n=(len(frames)-1)*120
 out=np.zeros(n+960,frames.dtype)
 weights=np.zeros(n+960,frames.dtype)
 for k in range(8):
  rows=frames[k::8]
  if not len(rows):continue
  dest=slice(k*120,k*120+rows.size)
  out[dest].reshape(-1,960)[:]+=rows
  weights[dest].reshape(-1,960)[:]+=window**2
 return out[480:-480]/weights[480:-480]

@lru_cache(12)
def cycle(partials):
 phase=np.linspace(0,2*np.pi,32769)
 return sum(np.sin(h*phase+.32*h**1.4) for h in range(1,partials+1))

def harmonic_source(phase,hz,partials):
 # The common, fully in-band stack is periodic. Interpolate a cached
 # cycle at full-precision phase. Retain the per-harmonic cutoff at high F0.
 if np.max(hz)*partials<=9300:
  tab=cycle(partials)
  p=phase*(32768/(2*np.pi))
  j=np.floor(p).astype(np.int64)
  a=p-j;j&=32767
  return tab[j]+a*(tab[j+1]-tab[j])
 out=np.zeros_like(phase)
 highest=np.max(hz)
 for h in range(1,partials+1):
  partial=np.sin(h*phase+.32*h**1.4)
  if highest*h>9300:partial*=np.clip((10500-hz*h)/1200,0,1)
  out+=partial
 return out

def render_releases(x,y,X,E,mask,pitch,phi,trace,c):
 # F0 marks periodic excitation, not the full acoustic extent of speech.
 # Substitute for the dry fallback whenever the pitch detector drops out during speech.
 # Local STFT slices share the main transform's 40 ms window / 5 ms hop.
 if trace is not None:trace['release']=[]
 # Never use punctuation or spelling to decide whether sound is over.
 # Include short breaks between two voiced regions, wherever they occur.
 gaps=np.flatnonzero(np.diff(np.r_[0,~mask,0].astype(int))).reshape(-1,2)
 if not gaps.size:return
 scale=max(np.std(x),1.e-6)
 partials=c['partials'] if c else 52
 tone=(1-c['breath']*.01)*(1-c['noise']*.01) if c else 1.
 rng=np.random.default_rng(1097+(c['seed'] if c else 0))
 freq=np.arange(len(X),dtype=np.float32)[:,None]*25
 fft=analysis
 envelope=lambda z:np.sqrt(sm(abs(z)**2,3.6,axis=0)+1e-12)
 norm=lambda z:np.sqrt(np.sum(abs(z)**2,axis=0)+1e-14)
 for lo,hi in gaps:
  # Match the smoothed voicing crossfade, including its fade-in before
  # the first unpitched frame. Neighbouring gaps may share that fade.
  frames=np.arange(max(0,lo-5),min(len(mask),hi+5))
  weight=sm(((frames>=lo)&(frames<hi)).astype(float),.95)
  a=max(0,int(lo*2.5)-14)
  b=min(X.shape[1],int(np.ceil(hi*2.5))+15)
  ix=slice(a*120,(b-1)*120)
  t=np.arange(ix.start,ix.stop)
  w=np.interp(t,frames*300,weight)
  spec=X[:,a:b]
  energy=norm(spec)
  # Relative energy controls the plot and the hold reset only.
  # It never gates audio. Local energy follows the source to zero.
  activity=np.clip((energy/scale-.014)/.025,0,1)
  activity=activity**2*(3-2*activity)
  # Use the first upcoming tone on attacks. With no reliable pitch
  # at all, the configured centre supplies a carrier for low bands.
  hz=pitch[max(lo-1,0)]
  phase=phi[lo*300]+(t-lo*300)*hz*2*np.pi/24000
  harmonic=fft(harmonic_source(phase,hz,partials))
  noise=fft(rng.normal(size=len(t))*(1+.48*tone*np.cos(phase)))
  # Vowel tails keep the last note. A fricative dominated by treble
  # instead uses spectrally shaped noise, with no new pitched component.
  low=(norm(spec[:44])/energy)**2
  periodic=tone*np.clip((low-.055)/.45,0,1)
  # Do not hold the prior vowel over a real pause into a new attack.
  quiet=ss.convolve((activity<.04).astype(int),np.ones(12,dtype=int),mode='same',method='direct')
  pauses=np.flatnonzero((quiet>=12)&(np.arange(len(quiet))+a>lo*2.5+5))
  if lo and pauses.size:periodic[pauses[0]:]=0.
  ceiling=min(3000,partials*hz)
  power=periodic*np.clip((ceiling+150-freq)/300,0,1)
  Z=harmonic/envelope(harmonic)*np.sqrt(power)+noise/envelope(noise)*np.sqrt(1-power)
  Z*=E[:,a:b]
  Z*=np.minimum(2,energy/norm(Z))
  residual=inverse(Z)
  # Preserve short releases (e.g. a final stop) that otherwise spread
  # across the 40 ms analysis window. Measure power on 5 ms hops.
  n=min(len(residual),len(x[ix]))
  def power_curve(data):
   samples=data[:n//120*120].reshape(-1,120)
   return sm(np.mean(samples**2,axis=1),1.2)
  reference=power_curve(x[ix])
  measured=power_curve(residual)
  gain=np.sqrt(reference/(measured+1e-20))
  residual[:n]*=np.interp(np.arange(n),np.arange(len(gain))*120+60,np.minimum(1.65,gain))
  y[ix]+=w[:n]*residual[:n]
  if trace is not None:
   centres=(np.arange(lo,hi)+.5)*2.5-a
   active=np.interp(centres,np.arange(b-a),activity)>.35
   pitched=np.interp(centres,np.arange(b-a),periodic)>.4
   for channel,note in [(active&pitched,round(float(hz),1)),(active&~pitched,0)]:
    for l,r in np.flatnonzero(np.diff(np.r_[0,channel,0].astype(int))).reshape(-1,2):
     trace['release'].append([int(lo+l),int(lo+r),note])

 if trace is not None:trace['release'].sort()

def vowel_release(x,X,mask,d,trace):
 # A stretched, terminal open vowel can give the decoder a second /s/
 # after voicing. A real final fricative never enters this branch.
 j=trace.get('openVowel')
 if j is None or not mask.any():return x
 # Token alignment uses a three-tick lookahead. STFT hop is 5 ms.
 start=max(0,int(sum(d[:j])-3)*5,int((np.flatnonzero(mask)[-1]+1)*2.5)-15)
 stop=min(X.shape[1],int(sum(d[:j+1]))*5)
 if stop-start<7:return x
 z=X[:,start:stop]
 power=abs(z)**2
 total=power.sum(axis=0)
 # Require a distinct return of energy (>6 dB after a trough), sustained
 # for 25 ms, with almost all the power above 4 kHz. Keep a normal decay.
 hiss=(power[160:].sum(axis=0)>.88*total)&(total>4*np.minimum.accumulate(total)+1e-12)
 hits=np.flatnonzero(np.convolve(hiss,np.ones(5),'valid')==5)
 if not hits.size:return x
 # Soften both edges, leave the lower band and all sample positions intact.
 weight=sm(np.convolve(hiss.astype(float),np.ones(7),'same')[:len(hiss)].clip(0,1),1.6)
 band=np.clip((np.arange(len(z))-120)/40,0,1)
 removed=np.zeros_like(X)
 removed[:,start:stop]=z*(.99*band[:,None]*weight)
 X-=removed
 trace['deess']=[(start+int(hits[0]))*5,(start+int(hits[-1])+5)*5]
 return x-inverse(removed)[:len(x)]

def vowel_core(ph,samples):
 from anatomy import NUCLEI
 # Use vowel times as bounds, not as exact acoustic landmarks. Score
 # contiguous 25 ms windows on the dry decoder signal, 5 ms apart.
 best=0.;core=None
 for phone,l,h in ph:
  name=phone.strip('ˈˌ')
  if not name or name[0] not in NUCLEI or name in ('ə','ᵊ','ɐ') or h-l<75:continue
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

def vowel_tail(arr,phone,mask,pitch,phi,X,E,c,trace):
 # Only replace an identified, non-speech release of a stretched final
 # vowel. Real final consonants and ordinary decays remain intact.
 core=vowel_core([phone],arr[:,0])
 if not core:return
 _,offset,width,_=core
 last=int(np.flatnonzero(mask)[-1])
 # F0 can outlive the vowel. Locate the last strong low-band frame
 # near the periodic core without letting a high-band burst revive it.
 clock=(last+1)*300
 end=(phone[1]+offset+width)*24
 lo=max(0,clock-6000)
 band=np.linalg.norm(X[:65,lo//120:clock//120],axis=0)
 if not band.size:return
 strong=np.flatnonzero(band>.35*band.max())
 if not len(strong):return
 edge=lo+(int(strong[-1])+1)*120
 if abs(edge-end)>width*12 or edge+960>=len(arr):return
 # Measure on voiced audio, not the full token (which includes silence).
 ms=5*round(width*c['tailRatio']/500)
 ms=min(ms,(len(arr)-edge)//120*5)
 if ms<=0:return
 fade=min(840,width*12)
 start=edge-fade
 if start<1440:return
 ref=np.median(E[:,edge//120-12:edge//120-3],axis=1)
 hz=float(pitch[last])
 # Keep phase through the crossfade. Only analyse a small neighbourhood.
 a=(start-960)//120*120
 b=min(len(arr),edge+ms*24+960)
 phase=phi[a:b].copy()
 phase[edge-a:]=phi[edge]+np.arange(b-edge)*2*np.pi*hz/24000
 y=analysis(harmonic_source(phase,hz,c['partials']))
 shape=np.sqrt(sm(abs(y)**2,3.6,axis=0)+1e-12)
 carrier=inverse(y*np.minimum(1,ref[:,None]/shape))[start-a:edge+ms*24-a]
 ref_rms=carrier[:fade].std()
 if ref_rms<1e-7:return
 gain=arr[start:edge,1].std()/ref_rms
 def smooth(t):
  t=np.clip(t,0,1)
  return t*t*(3-2*t)
 t=np.arange(len(carrier))
 blend=smooth(t/fade)
 release=np.exp(-1.45*t/(24*ms))*(1-smooth((t-fade)/(24*ms)))
 # Fade both inputs out together. The replacement is identical in both
 # channels, so a downstream dry contribution cannot reintroduce the hiss.
 arr[start:]*=(1-smooth(np.arange(len(arr)-start)/fade))[:,None]
 arr[start:edge+ms*24]+=np.clip(carrier*gain*release*blend,-.98,.98)[:,None]
 trace['vowelTail']=[round(edge/24,2),width,ms,round(hz,1)]

def acoustic_channel(arr,a):
 # Preserve the sample clock and use the same transfer for both mixer inputs.
 hz=np.arange(481)*25.
 db=np.interp(np.log2(np.maximum(hz,1)/100),np.arange(7),a['eq'])
 db+=np.interp(np.log2(np.maximum(hz,1)/50)*3,np.arange(25),a['response'])
 gain=np.power(10,np.clip(db,-52,18)/20).astype(np.float32)[:,None]
 ir=np.zeros(max(a['decayMs'],a['slapMs'],a['reflectionMs'])*24+1,np.float32)
 if a['space']:
  t=np.arange(len(ir))/24
  noise=np.random.default_rng(931).standard_normal(len(ir))*np.exp(-6.908*t/a['decayMs'])*(t>13)
  ir[:]=noise*(a['space']*.01/np.linalg.norm(noise))
 ir[0]=1
 ir[a['reflectionMs']*24]+=a['early']*.01
 ir[a['slapMs']*24]+=a['slap']*.01
 out=np.empty_like(arr)
 for i,x in enumerate(arr.T):
  z=analysis(x)
  if a['formant']!=100:
   env=sm(np.log(np.maximum(abs(z),1e-6)),5,axis=0)
   idx=np.minimum(np.arange(len(z))*100/a['formant'],len(z)-1)
   j=idx.astype(int);frac=(idx-j).astype(np.float32)[:,None]
   shift=env[j]*(1-frac)+env[np.minimum(j+1,len(z)-1)]*frac
   z*=np.exp(np.clip(shift-env,-1.3,1.3))
  y=inverse(z*gain)[:len(x)]
  if a['dynamics']:
   # Soft envelope on 5 ms frames. Preserve release samples and word timing.
   rms=np.sqrt(np.mean(np.pad(y,(0,(-len(y))%120)).reshape(-1,120)**2,axis=1))
   env=sm(rms,2.5)
   rel=np.clip(env/max(1e-6,np.percentile(env,85)),.01,1.5)
   y*=np.interp(np.arange(len(y)),np.arange(len(env))*120+60,rel**(a['dynamics']/100))
  if a['space'] or a['early'] or a['slap']:
   y=ss.fftconvolve(y,ir)[:len(x)]
   end=min(480,len(y));y[-end:]*=np.linspace(1,0,end)
  out[:,i]=y*min(16.,np.sqrt((x*x).mean()/max(1e-12,(y*y).mean())),.975/max(1e-6,abs(y).max()))
 return out

def quiet_point(arr,start,end):
 # 20 ms windows on both channels. Stay inside the inter-word gap.
 a=max(0,start+10)*24
 b=min(len(arr),(end-10)*24)
 if b-a<480:return None
 rms=np.mean(arr[a:a+(b-a)//120*120].reshape(-1,120,2)**2,axis=(1,2))
 power=np.convolve(rms,np.ones(4)/4,mode='valid')
 i=int(power.argmin())
 return int(a//24+i*5+10) if power[i]<10**(-44/10) else None

def render_audio(x,d,f,ps,words,key,c=None,trace=None):
 x=x.astype(float,copy=False)
 assert len(d)==len(ps)+2
 if c and c.get('limitPitch') and trace is not None and 'preLimit' in trace:
  f=np.asarray(trace['preLimit'],dtype=f.dtype)
 t=np.arange(len(x))/24000;u=np.arange(len(f))/80;mask=f>55
 v=np.interp(t,u,sm(mask.astype(float),.95))
 root=120 if key.startswith('onyx') else 165
 pull=.17
 if c:
  root=c['root'];pull=c['pull']/100
 # Anchor on the starting note. Including the gesture in its own median
 # would raise both the lead-in and the peak when oscillator pull is high.
 reference=f
 edge=trace.pop('boundaryBase',None) if trace is not None else None
 if c and c['autoOsc'] and (edge or trace.get('questions')):
  reference=f.copy()
  if edge:reference[edge[0]]=edge[1]
  before_edge=reference.copy()
  for a,b,_ in trace.get('questions',[]):
   ids=np.flatnonzero(mask[a:b])+a
   if len(ids):reference[ids]=f[ids[0]]
 # Reliability selects a pitch reference, never a dry audio path.
 pitch=sm(np.interp(u,u[mask],np.log2(reference[mask])),1.55) if mask.any() else np.full(len(f),np.log2(root))
 if c and c['autoOsc'] and mask.any():
  # A register belongs to this passage's delivered F0. Follow the actual
  # synthesis groups, splitting long phrase groups at word boundaries.
  bounds={0,len(f)}
  bounds.update(int(i*2) for i,ch in zip(np.cumsum(d),'_'+ps+'_') if ch in ' .,!?:;')
  for a,b,_ in trace['groups']:bounds.update((a,b))
  cuts=sorted(bounds)
  anchors=pitch.copy()
  for a,b in zip(cuts,cuts[1:]):
   part=reference[a:b][mask[a:b]]
   if len(part):anchors[a:b]=np.median(np.log2(part))
  # Do not sweep across a stop or introduce a discontinuity in phase.
  anchors=np.interp(u,u[mask],anchors[mask])
  pitch=2**((1-pull)*pitch+pull*anchors)
  pitch=track_notes(pitch,mask,cuts,ps,c)
 else:pitch=2**((1-pull)*pitch+pull*np.log2(root))
 rng=np.random.default_rng(c['seed'] if c else 32)
 if c:
  # The word anchor otherwise flattens even a deliberately rising F0.
  # Keep the oscillator's own starting note, then follow the delivered
  # interval. A fixed oscillator remains fixed.
  if c['autoOsc']:
   for a,b,_ in trace.get('questions',[]):
    ids=np.flatnonzero(mask[a:b])+a
    if len(ids):pitch[ids]=pitch[ids[0]]*before_edge[ids]/before_edge[ids[0]]
   if edge:pitch[edge[0]]*=f[edge[0]]/before_edge[edge[0]]
  # Independent cycle-scale pitch fluctuations and turbulent excitation.
  pitch*=np.exp2(rng.normal(0,c['jitter']*.0018,len(pitch)))
  if c['autoOsc']:
   trace['oscLimited']=int(np.count_nonzero(mask&((pitch<c['oscLow'])|(pitch>c['oscHigh']))))
   pitch=np.clip(pitch,c['oscLow'],c['oscHigh'])
  if c.get('limitPitch'):pitch=np.minimum(pitch,c['pitchCeiling'])
  trace['osc']=np.where(mask,pitch,0).round(1).tolist()
 freqs=np.interp(t,u,pitch)
 phi=np.cumsum(freqs/24000)*np.pi*2
 wave=harmonic_source(phi,freqs,c['partials'] if c else 52)
 if c and c['noise']:
  a=c['noise']*.01
  wave=wave*(1-a)+a*rng.normal(size=len(wave))*wave.std()
 fft=analysis
 X=fft(x);H=fft(wave)
 if trace is not None:x=vowel_release(x,X,mask,d,trace)
 env=lambda a:np.sqrt(sm(abs(a)**2,3.6,axis=0)+1e-12)
 freq=np.arange(len(X),dtype=np.float32)[:,None]*25
 E=env(X)
 if c:
  if c['mode']==6:
   e=trace['event'];start=max(0,int(e['start']/5));end=max(start+1,int(e['end']/5))
   if start<E.shape[1]:
    # Hold the filter shape, retain the syllable energy.
    ref=E[:,start:start+1]
    amp=np.linalg.norm(E,axis=0)/max(1e-8,np.linalg.norm(ref))
    w=np.clip((end+max(1,c['recover']/5)-np.arange(E.shape[1]))/max(1,c['recover']/5),0,1)*c['amount']*.01
    w[:start]=0;E=E*(1-w)+ref*amp*w
  E=E*c['env']*.01+(1-c['env']*.01)*np.sqrt(np.mean(E**2,axis=0))
  E*=np.power(10,np.clip(np.log2(np.maximum(np.arange(len(E))*25,100)/1000)*c['tilt'],-18,18)[:,None]/20)
 Y=H*np.minimum(1,E/env(H))
 g=np.clip((6500-freq)/2700,0,1)*(.98-.22*np.exp(-((freq-1800)/1000)**2))
 if c:g=1-(1-g)*c["bypass"]*.01
 y=inverse(Y*g+X*(1-g))[:len(x)]
 # Crossfade two synthesized signals. Only the downstream mix control
 # selects the complete unprocessed channel.
 y=v*y
 render_releases(x,y,X,E,mask,pitch,phi,trace,c)
 if c and c['breath']:
  # Shape aperiodic excitation independently of the harmonic source.
  # Smooth the spectral envelope to remove pitch combs. Keep unvoiced consonants.
  strength=c['breath']*.01
  target=env(X);smooth=sm(target,5.5,axis=0)
  air=fft(rng.normal(size=len(x)))
  high=(freq/(freq+420))**1.65
  aspirated=air*high*smooth/np.maximum(env(air),1e-6)
  norm=lambda z:np.sqrt(np.sum(abs(z)**2,axis=0)+1e-12)
  aspirated*=np.minimum(4.,norm(X)/norm(aspirated))
  whisper=inverse(aspirated)[:len(x)]
  weight=np.clip(strength,0.,1.)
  y=y*np.sqrt(1-weight)+whisper*np.sqrt(weight)
 arr=np.column_stack([x,y])
 if c and c['mode']==7:
  # Loop a waveform in place. No extra samples and no loss of alignment.
  e=trace['event'];a=max(0,e['start']*24);b=min(len(x),e['end']*24)
  indices=np.arange(max(0,b-a))
  if len(indices)>0:
   length=max(1,min(c['lag']*24,len(indices)//max(1,c['repeat'])))
   k=indices%length
   w=(np.minimum(1,np.minimum(k,length-k)/65)*c['amount']*.01)[:,None]
   arr[a:b]=arr[a:b]*(1-w)+arr[a+k]*w
 arr*=.094/np.maximum(arr.std(0),1e-6);arr=.98*np.tanh(arr)

 # Voicing ends before speech does. Keep the decoder's full token clock,
 # including consonants and releases after the final voiced frame.
 # Kokoro trims three leading ticks. Native VITS retains its onset.
 trim=0 if trace and trace.get('native') else 3
 b=np.maximum(0,(np.cumsum(d)-trim)*25);out=[];i=0
 for word,ph in words:
  i=ps.index(ph,i);start=i;phones=[];label=''
  for token in ph:
   label+=dict(I='aɪ',O='oʊ',A='eɪ',T='ɾ',W='aʊ',Y='ɔɪ').get(token,token);i+=1
   if token not in 'ˈˌ':
    phones.append([label,int(b[start]),int(b[i])]);start=i;label=''
  if ph in '.,:;?!' and out:out[-1][0]+=word
  else:out.append([word,phones])
 if c and c.get('tailRatio') and trace and trace.get('deess') and out and out[-1][1]:
  vowel_tail(arr,out[-1][1][-1],mask,pitch,phi,X,E,c,trace)
 if c and c.get("acoustics"):arr=acoustic_channel(arr,c["acoustics"])
 if c and c.get('levelEnd'):
  arr*=np.power(10,np.linspace(0,c['levelEnd']/20,len(arr)))[:,None]
  arr*=min(1,.979/max(1e-8,np.max(abs(arr))))
 return arr,out

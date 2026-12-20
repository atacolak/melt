"""Adapter for dnhkng/GLaDOS 0.1 with native Piper durations and MELT output."""
import json, hashlib, importlib.util,sys,types
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy.signal import resample_poly
from fetch_glados import root,REV,FILES

@lru_cache(None)
def load():
 d=root()
 if not (d/'READY').is_file() or (d/'READY').read_text()!=REV:raise ValueError('Install the optional voice with python fetch_glados.py')
 try:import onnxruntime as ort
 except ImportError:raise ValueError('Install requirements-glados.txt in the worker environment')
 src=d/'phonemizer.py'
 if hashlib.sha256(src.read_bytes()).hexdigest()!=FILES[src.name]:raise ValueError('Unverified phonemizer')
 # Load only the pinned, MIT-licensed phonemizer, with local data and CPU adapters.
 prefix='_melt_glados'
 rt=types.ModuleType(prefix+'.onnx_runtime')
 rt.audio_providers=lambda:['CPUExecutionProvider']
 rt.report_session_providers=lambda *a:None
 res=types.ModuleType(prefix+'.utils.resources')
 res.resource_path=lambda s:d/Path(s).name
 sys.modules[rt.__name__]=rt;sys.modules[res.__name__]=res
 spec=importlib.util.spec_from_file_location(prefix+'.TTS.phonemizer',src)
 mod=importlib.util.module_from_spec(spec);sys.modules[spec.name]=mod;spec.loader.exec_module(mod)
 # Without these entries the upstream tokenizer reads I'll as ill and we'll as well.
 mod._NEGATIVE_CONTRACTIONS.update({"i'll":"ˈaɪl","we'll":"wˈiːl","you'll":"jˈuːl","he'll":"hˈiːl","she'll":"ʃˈiːl","they'll":"ðˈeɪl","we're":"wˈɪɹ","you're":"jˈʊɹ","they're":"ðˈɛɹ","i've":"ˈaɪv","we've":"wˈiːv","you've":"jˈuːv","they've":"ðˈeɪv","i'm":"ˈaɪm"})
 def dictionary(path):
  data=json.loads(path.with_suffix('.json').read_text())
  return {int(k):v for k,v in data.items()} if path.stem=='idx_to_token' else data
 mod.Phonemizer._load_pickle=staticmethod(dictionary)
 opt=ort.SessionOptions();opt.intra_op_num_threads=3;opt.inter_op_num_threads=1
 return mod.Phonemizer(),json.loads((d/'glados.json').read_text())['phoneme_id_map'],ort.InferenceSession(str(d/'timed.onnx'),sess_options=opt,providers=['CPUExecutionProvider'])

def render(words,c):
 import parselmouth
 g,table,model=load()
 tokens=[''.join(t[0] for t in w) for w in words]
 native=g.convert_to_phonemes(tokens,'en_us')
 # Map native word boundaries to MELT's display labels. Individual IPA boundaries
 # inside each word are estimates. The waveform is produced exclusively by VITS.
 ids=table['^'][:];groups=[]
 for i,(ph,w) in enumerate(zip(native,words)):
  if i:
   ids.extend(table[' ']+table['_']);groups.append((len(ids),1))
  for ch in ph:
   if ch in table:ids.extend(table[ch]+table['_'])
  groups.append((len(ids),sum(len(x[1]) for x in w)))
 ids.extend(table['$'])
 if not 3<len(ids)<=1500:raise ValueError('Unsupported GLaDOS text length')
 wave,ds=model.run(None,{'input':np.array([ids],np.int64),'input_lengths':np.array([len(ids)],np.int64),'scales':np.array([.667,100/c['rate'],.8],np.float32)})
 x=resample_poly(wave.reshape(-1),160,147)
 if not 1200<len(x)<1400000 or not np.isfinite(x).all():raise ValueError('Invalid Piper output')
 edges=np.r_[0,ds.flatten().cumsum()]*len(x)/float(ds.sum())/600
 pos=[0,edges[1]]
 for end,count in groups:pos.extend(np.linspace(pos[-1],edges[end],count+1)[1:])
 pos.append(edges[-1]);dur=np.diff(np.rint(pos)).astype(int)
 # The shared waveform renderer uses a 40 Hz symbol clock and an 80 Hz F0 clock.
 duration=max(4,int(np.ceil(len(x)/600)))
 dur[-1]+=duration-int(dur.sum());x=np.pad(x,(0,duration*600-len(x)))
 pitch=parselmouth.Sound(x,sampling_frequency=24000).to_pitch(time_step=.0125,pitch_floor=70,pitch_ceiling=490)
 f=np.interp(np.arange(duration*2)/80,pitch.xs(),pitch.selected_array['frequency'],left=0,right=0)
 level=np.sqrt((x.reshape(-1,300)**2).mean(1)).tolist()
 ticks=dur.tolist()
 tr=dict(native=True,base=f.tolist(),f=f.tolist(),target=f.tolist(),n=level,before=level,raw=ticks,ticks=ticks,groups=[],steps=[],gaps=[],vowels=[],breaks=[],landings=[],event={},asr=[],asr0=[],eligible=0)
 return x,dur,f,tr

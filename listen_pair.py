"""Send anonymised audio to an explicitly selected OMP audio-capable model."""
import argparse,json,subprocess,tempfile
from pathlib import Path
import soundfile as sf
import numpy as np
from scipy.signal import resample_poly

def sample(path):
 x,s=sf.read(path,always_2d=True)
 x=resample_poly(x.mean(1),16000,s)
 if not len(x) or not np.isfinite(x).all() or max(abs(x))<.0001:raise ValueError('Invalid audio')
 return x*min(.075/np.sqrt(np.mean(x*x)),.96/max(abs(x)))

def ballot(model,ref,a,b):
 with tempfile.TemporaryDirectory() as d:
  gap=np.zeros(16000)
  sf.write(Path(d)/'listen.wav',np.concatenate([ref,gap,a,gap,b]),16000)
  cmd=['omp','--model',model,'--thinking','high','--mode','json','--no-tools','--no-context-files','--no-title','--no-prewalk','--no-session','--no-extensions','--no-skills','--no-rules','--no-spotlight','--no-judge','-p','@listen.wav',
   'Listen to three clips in sequence: reference, A, B. Which recreation matches the reference voice and delivery more closely? Check word errors, stretched vowels, gaps, pitch and timbre. Identical candidates must tie. Do not infer file names. Give one short audible reason with a specific word. If no audio choose unavailable. JSON only {"pick":"A" or "B" or "tie" or "unavailable","reason":"..."}']
  r=subprocess.run(cmd,cwd=d,text=True,capture_output=True,timeout=180,check=True)
  for line in r.stdout.splitlines():
   if not line.startswith('{'):continue
   z=json.loads(line);m=z.get('message',{})
   if z.get('type')=='message_end' and m.get('role')=='assistant' and m.get('stopReason')=='stop':
    a=''.join(c['text'] for c in m['content'] if c['type']=='text')
    ans=json.loads(a[a.index('{'):a.rindex('}')+1])
    if ans.get('pick') in ('A','B','tie','unavailable'):return ans
  raise RuntimeError('No valid audio verdict')

def evaluate(model,ref,a,b):
 for label,x,y,expected in [('same',a,a,'tie'),('exact-second',a,ref,'B'),('exact-first',ref,a,'A')]:
  v=ballot(model,ref,x,y)
  print(json.dumps({label:v}),flush=True)
  if v['pick']!=expected:return 'uncalibrated'
 x=ballot(model,ref,a,b);y=ballot(model,ref,b,a)
 print(json.dumps(dict(forward=x,reverse=y)),flush=True)
 return x['pick'] if {'A':'B','B':'A','tie':'tie'}.get(x['pick'])==y['pick'] else 'inconclusive'

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--model',required=True)
 for k in ('reference','A','B'):p.add_argument(k,type=sample)
 a=p.parse_args();print(evaluate(a.model,a.reference,a.A,a.B))

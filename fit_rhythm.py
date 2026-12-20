"""Estimate Kokoro predictor style and symbol timing from same-text recordings."""
from pathlib import Path
import json, argparse, copy
import torch, numpy as np, soundfile as sf
from torch.nn import functional as F
from phonetime import align

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('profile',type=Path)
p.add_argument('manifest',type=Path,help='JSON list of {text,file,split} with split train or align')
p.add_argument('out',type=Path,help='New directory. Existing files are never replaced.')
args=p.parse_args()
M=args.out.resolve()
base=args.manifest.resolve().parent
records=json.loads(args.manifest.read_text())
profile=json.loads(args.profile.read_text())
if profile.get('engine','kokoro')!='kokoro' or profile.get('language','en')!='en':p.error('Use English Kokoro.')
if any(k in profile['synthesis'] for k in ('rhythmPrint','phoneClock')) or set(profile['muted'])&{3,4}:p.error('Start with an unfitted, unmuted rhythm and timing layer.')
if not records or any(r['split'] not in ('train','align') for r in records):p.error('Need train or align examples.')
M.mkdir(parents=True)
import worker
torch.set_num_threads(3)
model=worker.load_model('kokoro').requires_grad_(False)
device=model.device
examples=[];clocks={};seen=set()
def save(path,x):path.write_text(json.dumps(x,ensure_ascii=False,indent=2,allow_nan=False))
for i,row in enumerate(records):
 r={}
 pcm=worker.run(dict(_profile=profile,text=row['text'],language='en',engine='kokoro'),capture=r).split(b'\n',1)[1]
 x=np.frombuffer(pcm,dtype='<i2').astype(float)/32768
 dur,cost=align(x,24000,*sf.read(base/row['file']),r['ticks'],'_'+r['ps']+'_')
 if r['ps'] in seen:raise ValueError('Duplicate phoneme sequence across examples')
 seen.add(r['ps'])
 r.update(target=dur.tolist(),dtw=float(cost))
 save(M/f'{i}-clock.json',r)
 if row['split']=='train':examples.append(r)
 else:clocks[r['ps']]=r['target']
 print(i,row['split'],sum(r['ticks']),sum(r['target']),round(cost,3))

def emit(tag,**changes):
 q=copy.deepcopy(profile);q['synthesis'].update(changes)
 q['name']=q.get('name',q['voice'])+' · '+tag
 worker.resolve_profile(json.dumps(q).encode())
 save(M/(tag+'.json'),q)
if clocks:emit('align',phoneClock=clocks)
if not examples:raise SystemExit(0)
def inputs(r):
 ids=torch.tensor([[0]+[model.vocab[ch] for ch in r['ps']]+[0]],device=device)
 lens=torch.tensor([ids.shape[1]],device=device);mask=torch.zeros_like(ids,dtype=torch.bool)
 h=model.bert_encoder(model.bert(ids,attention_mask=(~mask).int())).transpose(-1,-2)
 return h,lens,mask
def predict(args,v):
 h,lens,mask=args
 d=model.predictor.text_encoder(h,v,lens,mask)
 z,_=model.predictor.lstm(d)
 return torch.sigmoid(model.predictor.duration_proj(z)).sum(-1).flatten()
def arr(x):return torch.tensor(x,dtype=torch.float32,device=device)
pool=[]
for r in examples:
 a=inputs(r);v=arr(r['style']);b=predict(a,v).detach()
 # Account for existing MELT timing modifiers by fitting the residual.
 rel=(arr(r['target'])/arr(r['ticks'])).clamp(.48,2.)
 mask=arr([0 if c in '_ˈˌ' else 1. for c in '_'+r['ps']+'_'])
 pool.append((a,b*rel,mask))
v0=torch.stack([arr(r['style']) for r in examples]).mean(0)
v=v0.clone().requires_grad_(True);opt=torch.optim.Adam([v],lr=.009)
def loss(row):
 a,t,mask=row;pred=predict(a,v)
 return (mask*F.smooth_l1_loss((pred+.3).log(),(t+.3).log(),beta=.23,reduction='none')).sum()/mask.sum()+.4*(pred.sum()/t.sum()).log().square()
with torch.backends.cudnn.flags(enabled=False):
 rng=np.random.default_rng(302)
 for it in range(181):
  if it%len(pool)==0:order=rng.permutation(len(pool))
  if it in [0,45,90,180]:
   print('fit',it,np.mean([loss(r).detach().item() for r in pool]),'delta',float((v-v0).detach().abs().mean()))
   save(M/f'v{it}.json',v.detach().cpu().flatten().tolist())
  if it==180:break
  if it in (90,145):opt.param_groups[0]['lr']*=.4
  opt.zero_grad();err=loss(pool[order[it%len(pool)]])+.6*(v-v0).square().mean()
  err.backward();opt.step()
  with torch.no_grad():v.copy_(v0+(v-v0).clamp(-.35,.35))

style=dict(rhythmPrint=v.detach().cpu().flatten().tolist(),rhythmAmount=100)
emit('rhythm',**style)
if clocks:emit('both',phoneClock=clocks,**style)

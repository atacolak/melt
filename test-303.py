"""Offline fast validation for fitting, alignment and layer bypass."""
from pathlib import Path
import json,subprocess
import numpy as np
import anatomy
from phonetime import align
root=Path(__file__).resolve().parent
k='ə b'
s=dict(phoneClock={k:[4,5,2,4,3]},rhythmPrint=[.05]*128,rhythmAmount=100,
       voicePrint=[.03]*128,identity=70,identityEnd=100,pitchEnd=-3,levelEnd=-8)
c=anatomy.config(s)
for key,value in [('phoneClock',{k:[1]}),('phoneClock',{k:[0]*5}),('rhythmPrint',[1]*127),('rhythmAmount',101),('identityEnd',131),('pitchEnd',13),('levelEnd',7)]:
 try:anatomy.config({**s,key:value})
 except ValueError:continue
 raise AssertionError(key)
p=json.loads((root/'voices/serona-flow.json').read_text())
p.update(synthesis=s,muted=[0,3,4,8])
out=json.loads(subprocess.check_output(['node','profile.cjs'],input=json.dumps(p).encode(),cwd=root))['design']
assert not set(s)&out.keys()
p.update(muted=[])
out=json.loads(subprocess.check_output(['node','profile.cjs'],input=json.dumps(p).encode(),cwd=root))['design']
assert all(out[key]==v for key,v in s.items())
x=np.sin(np.linspace(0,400,7200))
a,cost=align(x,16000,x,16000,[4,5,2,4,3],'_'+k+'_')
assert cost==0 and len(a)==5 and a.min()>=1
print('PASS: alignment, ranges, vector lengths, profile round trip and layer bypass')

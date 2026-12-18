"""Run with the MELT Python environment. No GPU or voice profile required."""
import numpy as np
from mixland import render_audio

def test():
 rng=np.random.default_rng(21)
 t=np.arange(24000)/24000
 f=np.zeros(80);f[:32]=120
 x=.1*np.sin(2*np.pi*143*t)
 x[12480:]=0
 hiss=rng.normal(0,.035,3361)
 x[12480:15840]=np.diff(hiss)
 def run(m,ps='af.'):
  tr={}
  a,words=render_audio(x,np.array([2,14,16,6,2]),m,ps,[['af','af'],['.','.']],'take',None,tr)
  assert a.shape==(24000,2) and np.isfinite(a).all()
  assert np.allclose(a[:,0],.98*np.tanh(x*(.094/x.std())),atol=1e-13,rtol=0)
  assert np.max(abs(a[18000:,1]))<1e-7
  return a,tr['release'],words
 a,tr,w=run(f)
 assert any(hz and i<=36<j for i,j,hz in tr)
 assert any(not hz and i<=48<j for i,j,hz in tr)
 for i,j in [(10440,12240),(13000,15400)]:
  y=a[i:j]
  assert .55<y[:,1].std()/y[:,0].std()<1.6
  assert abs(np.corrcoef(y.T)[0,1])<.65
 assert np.array_equal(a,run(f)[0])
 f[37:40]=119
 a,tr,w2=run(f)
 assert any(i<=34<j for i,j,h in tr)
 assert w==w2
 # No periodic prediction at all, unreliable sub-55 estimates, and an initial gap.
 for track in (np.zeros(80),np.full(80,32.),np.r_[np.zeros(19),np.full(14,121.),np.zeros(47)]):
  a,tr,_=run(track)
  assert any(i<=5<j for i,j,h in tr)
  assert a[:2700,1].std()>.02 and np.max(abs(a[:,1]))<1
  assert abs(np.corrcoef(a[:2700].T)[0,1])<.7
 print('OK • vowel, fricative, silence, timing, determinism, interior dropout')

if __name__=='__main__':test()

"""Deterministic prosody and spectral checks. Run offline without model weights."""
import numpy as np
from anatomy import config, contour
from mixland import analysis, vowel_release, render_audio

sym = '_a, a? a? a._'
d = np.array([12 if c=='a' else 2 for c in sym])
off = np.r_[0, d.cumsum()]
raw = np.repeat([120. if c=='a' else 0. for c in sym], 2*d)
raw[39:41] = 0.

def phrase(**kw):
    c = config(dict(questionScope=1, span=0, center=120, autoOsc=1, pull=100) | kw)
    trace = {}
    f = contour(sym, off, raw, c, trace)
    assert np.array_equal(f[raw==0],raw[raw==0])
    return c, trace, f

c, tr, f = phrase()
assert [row[2] for row in tr['questions']] == [True,False]
for a,b,_ in tr['questions']:
    assert np.isclose(12*np.log2(f[b-1]/f[a]),4)
assert np.allclose(f[tr['questions'][-1][1]:],raw[tr['questions'][-1][1]:])
assert phrase(questionScope=2)[1]['questions']==tr['questions'][:1]
assert phrase(questionScope=3)[1]['questions']==tr['questions'][1:]
for opts in [dict(questionScope=0),dict(questionChance=0),dict(questionLift=0)]:
    assert np.allclose(phrase(**opts)[2],raw)
assert np.array_equal(phrase(questionChance=50)[2],phrase(questionChance=50)[2])
for style in (1,2):
    _,notes,curve=phrase(questionShape=style,questionMs=100)
    for a,b,_ in notes['questions']:
        assert b-a<=8
        assert (curve[a:b].max()>curve[b-1])==(style==2)
# A locked note would flatten the lift if the oscillator missed the gesture.
time=np.arange(d.sum()*600)/24000
tone=.1*np.sin(2*np.pi*120*time)
render_audio(tone,d,f,sym[1:-1],[], 'take',c,tr)
for a,b,_ in tr['questions']:
    assert np.isclose(12*np.log2(tr['osc'][b-1]/tr['osc'][a]),4,atol=.02)

# The same high-band burst is legitimate in a closed syllable.
t=np.arange(24000)/24000
vowel=.1*np.sin(2*np.pi*180*t)*(t<.35)
burst=.08*np.sin(2*np.pi*8200*t)*((t>.46)&(t<.62))
x=vowel+burst
def clean(signal, trace):
    return vowel_release(signal,analysis(signal),np.arange(80)<30,[4,27,8,1],trace)
assert np.array_equal(clean(x,{}),x)
assert np.array_equal(clean(vowel,{'openVowel':1}),vowel)
trace={'openVowel':1}
y=clean(x,trace)
assert len(y)==len(x) and 'deess' in trace
assert np.array_equal(y[:8300],vowel[:8300])
assert y[11500:14000].std()<burst[11500:14000].std()*.03
print('PASS: question scope, probability, shape, unvoiced spans, oscillator, vowel release')

# A ratio follows the periodic core. Do not add a note on a clean release
# or replace an actual fricative, regardless of its high-band energy.
def held(signal,share,open_vowel=True):
    tr={'groups':[]}
    if open_vowel:tr['openVowel']=1
    y,_=render_audio(signal,[4,27,8,1],np.where(t<.35,180.,0.)[::300],
        'i.',[('me','i'),('.','.')],'take',config(dict(tailRatio=share)),tr)
    return y,tr
a,first=held(x,35)
b,second=held(x,65)
assert a.shape==b.shape==(24000,2)
assert first['vowelTail'][2]<second['vowelTail'][2]
assert abs(second['vowelTail'][1]*.65-second['vowelTail'][2])<=2.5
assert np.array_equal(a[:7000],b[:7000])
assert b[9030:9870,1].std()>a[9030:9870,1].std()
for signal,op in [(vowel,True),(x,False)]:
    dry,_=held(signal,0,op)
    wet,info=held(signal,65,op)
    assert 'vowelTail' not in info and np.array_equal(dry,wet)
print('PASS: proportional carrier tail, unchanged clean and fricative endings')

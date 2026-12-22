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

# The last word has two voiced frames. A short question may draw on the
# previous vowel, never an earlier clause, silence, or a previous sentence.
from anatomy import questions
def brief_ending(symbols,frames=2,window=175):
    clock=np.arange(len(symbols)+1)*2
    voiced=np.zeros(clock[-1]*2)
    for i,ch in enumerate(symbols):
        if ch=='a': voiced[i*4:i*4+4]=150
        if ch=='i': voiced[i*4:i*4+frames]=130
    gestures=list(questions(symbols,clock,voiced,config(dict(questionScope=1,questionMs=window))))
    return [g[0].tolist() for g in gestures]

assert brief_ending('_a i?_')==[[4,5,6,7,12,13]]
assert brief_ending('_a i?_',frames=0)==[]
assert brief_ending('_a i?_',frames=4)==[[12,13,14,15]]
assert brief_ending('_a, i?_')==[]
assert brief_ending('_a. i?_')==[]
assert brief_ending('_a    i?_')==[]
print('PASS: brief question endings respect the voiced window and clause boundaries')

# A stress symbol does not consume a phone row. The I token does consume one.
from anatomy import timed_syllables
phones = [['t',500,550],['ˈaɪ',550,675],['n',675,725],['i',725,775]]
assert timed_syllables('tˈIni',phones)==[['taɪ',0,175],['ni',175,100]]
assert timed_syllables('tˈIni',phones[:-1])==[]
assert timed_syllables('',[])==[]

from frontend import polar_marks
from anatomy import timing
from mixland import quiet_point
tokens=[[['Why','a'],['?','?']],[['Can','a']],[['you','a'],['?','?']]]
assert polar_marks(tokens)=={7}
c=config(dict(questionScope=4,questionLift=1))
c['polarMarks']={8}
hits=list(questions(sym,off,raw,c))
assert len(hits)==1 and np.isclose(hits[0][1][-1],2**(1/12))
for natural,paragraph,expected in [(0,100,8),(1,100,4),(1,150,6)]:
 c=config(dict(sentenceTime=200,naturalEnd=natural,paragraphTime=paragraph))
 c['paragraphEnd']=True
 clock=np.full(7,4)
 timing('_a. a._',clock,c,set())
 assert clock[2]==8 and clock[-2]==expected
samples=np.ones((24000,2))*.1
assert quiet_point(samples,100,450) is None
samples[4800:7200]=0
assert 200<=quiet_point(samples,100,450)<=300
print('PASS: selective questions, natural final duration, quiet holds')

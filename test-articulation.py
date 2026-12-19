"""Timing invariants. No speech model, device or user data needed."""
import numpy as np
from anatomy import config, timing, contour

sym='_a, a, a, a? a._'
commas=[i for i,ch in enumerate(sym) if ch==',']
vowels=[i for i,ch in enumerate(sym) if ch=='a']
def plan(**values):
    c=config(dict(vClass=4,vowel=75,**values))
    c['asides']=[(commas[0],commas[1],'a')]
    d=np.full(len(sym),8)
    events=[]
    off,_,marks,_=timing(sym,d,c,{commas[2]},events)
    f=np.full(off[-1]*2,160.)
    info={}
    contour(sym,off,f,c,info)
    return d,events,marks,info['asides']

legacy=plan()
assert all(legacy[0][i]==14 for i in vowels)
old=plan(asideGap=75,asideTone=-2)
assert old[2][:2]==[(commas[0],75),(commas[1],75)] and old[3][0][3]==-2
fixed=plan(asideVowel=100,asidePitch=-2,listVowel=25,endVowel=50)
assert list(fixed[0][vowels])==[16,16,10,12,12]
assert not any(delta for _,delta in fixed[2])
override=plan(asideVowel=100,asidePitch=2,asideGap=75,asideTone=-2,lengthen=50)
assert [override[0][i] for i in vowels[:2]]==[16,16]
assert not any(delta for _,delta in override[2]) and override[3][0][3]==2
assert list(plan(commaVowel=25)[0][vowels][:3])==[10,10,10]
ranges=dict(asideVowel=40,asideVowelMax=95,asidePitch=-4,asidePitchMax=-1,
            endVowel=10,endVowelMax=50,commaVowel=5,commaVowelMax=70)
a=plan(**ranges)
assert a[1:]==plan(**ranges)[1:]
assert a[1][0][3]!=a[1][1][3]
assert a[1]!=plan(**ranges,seed=5)[1]
assert [e[3] for e in a[1][:2]]==[e[3] for e in plan(**ranges,rate=88)[1][:2]]
for seed in range(60):
    _,edits,marks,asides=plan(seed=seed,**ranges)
    for _,_,key,pct,_,ms in edits:
        assert ranges[key]<=pct<=ranges[key+'Max'] and ms%25==0
    assert -4<=asides[0][3]<=-1 and not any(delta for _,delta in marks)
print('PASS: legacy timing, precedence, seeded vowel and pitch draws, unchanged gaps')

def rhythm(**values):
    s='_a, a, a. a!_'
    c=config(values)
    c['paragraphEnd']=True
    d=np.full(len(s),4)
    gaps=[]
    off=timing(s,d,c,{5},gaps=gaps)[0]
    return d,gaps,off

basic=rhythm()
assert np.all(basic[0]==4)
scaled=rhythm(commaTime=150,numberTime=75,sentenceTime=50,paragraphTime=200)
assert [row[2:] for row in scaled[1]]==[
    ['commaTime',150,200,300],['numberTime',75,200,150],
    ['sentenceTime',50,200,100],['paragraphTime',200,100,200]]
assert [d for d,c in zip(scaled[0],'_a, a, a. a!_') if c=='a']==[4]*4
assert rhythm(commaTime=0)[0].min()==1
draws=[rhythm(seed=i,commaTime=80,commaTimeMax=150)[1][0][3] for i in range(15)]
assert min(draws)>=80 and max(draws)<=150 and len(set(draws))>10
assert rhythm(commaTime=80,commaTimeMax=150,seed=4)[1][0][3]==draws[4]

# The last voiced frame is far from punctuation in the duration plan.
s='_a, a._'
off=np.arange(len(s)+1)*40
track=np.zeros(off[-1]*2)
track[80:115]=track[345:390]=165
def bend(**kw):
    return contour(s,off,track,config(dict(span=0,stairs=300,follow=100,**kw)))
neutral=bend()
for shift in [-7,7]:
    left=bend(ending=shift)
    right=bend(reset=shift)
    assert np.isclose(12*np.log2(left[114]/neutral[114]),shift)
    assert np.isclose(12*np.log2(right[345]/neutral[345]),shift)
    assert np.array_equal(right[:345],neutral[:345])
    assert not np.any(left[track==0]) and not np.any(right[track==0])
print('PASS: proportional model timing, pitch restart and approach across silent tails')

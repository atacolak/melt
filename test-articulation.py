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

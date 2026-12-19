"""Offline checks using the same English front end as the preview, CLI and studio."""
from frontend import normalize, compile_text
from chat_en import FORMS, LOWER_ONLY, expand_chat
import numpy as np
from anatomy import config, timing, contour

forms={**FORMS,**LOWER_ONLY}
for key,expected in forms.items():
    spoken,words,*_ = compile_text(key)
    assert spoken==expected and words,(key,spoken,expected)

def spoken(s,**kw):
    return normalize(s,**kw)[0]

assert spoken("BTW, ngl, tbh, tbf?")=="by the way, not gonna lie, to be honest, to be fair?"
assert spoken("B.T.W. are you here?")=="by the way are you here?"
assert spoken("id have done it")=="id have done it"
assert spoken("I’d have done it")=="I'd have done it"
assert spoken("btw, tbh",lex={'btw':'custom'})=='custom, to be honest'
assert spoken("BTW now!",lex={'btw now':'later'})=='later!'
assert compile_text("BTW",lex={'btw':'/bˈi/'})[1][0][0][1]=='bˈi'
literal="a@tbh.com https://example.com/btw @ngl #btw my-btw app/tbf btw.py tbh_x"
assert expand_chat(literal,[],set())==literal
assert spoken("`tbh` and **tbf**")=="tbh and to be fair"
assert spoken("ATM, BC, ID, US, AI.")=="ATM, BC, ID, US, AI."

def detect(s):
    pairs=[]
    compile_text(s,asides=pairs)
    return [text for _,text in pairs]

for s in ("One, two, three.", "Red, green, blue.", "Apples, oranges, and pears.",
          "Hey, Alex, are you there?", "Try 1, 2, 3.", "Is this right, or not?"):
    assert not detect(s),s
assert detect("X is, ahem, Y.")==["ahem"]
assert detect("The result is, tbh, unexpected.")==["to be honest"]
assert detect("We should, I think, wait.")==["i think"]
assert detect("The server, which was offline, is back.")==["which was offline"]

# Two comma offsets, only the inner word transposed. Neither touches the list gap.
sym='_a, he, i_'
c=config(dict(asideGap=75,asideTone=-2))
c['asides']=[(2,6,'he')]
d=np.full(len(sym),3)
off,_,_,_=timing(sym,d,c,set())
assert np.array_equal(np.flatnonzero(d!=3),[2,6]) and d[2]==d[6]==6
f=np.full(2*off[-1],160.)
t=contour(sym,off,f,c)
expected=f.copy()
expected[2*off[3]:2*off[6]]*=2**(-2/12)
assert np.allclose(t,expected)
print(f'PASS: {len(forms)} chat forms, overrides, protected text, asides, timing and pitch')

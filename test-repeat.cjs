'use strict'
const assert=require('node:assert/strict')
const Engine=require('./web/engine'),{MeltLayers,repeatChance,makePlan}=require('./web/shared')
function word(label,t,zipf,core=['i',50,100,0]){
 const m=[label,t,t+300,2,140,0,null,'i',0,'','i',null,[zipf,[],core]]
 return m
}
function test(words,bias=0,probability=100,gap=2){
 const p=MeltLayers.baseMix.slice()
 Object.assign(p,{1:probability,4:gap,84:100,85:1,88:1,91:bias})
 const e=new Engine(24000)
 e.set({seed:7,params:p});e.ev=words
 const plan=makePlan(e,words,{duration:10},null,0,new Set(),false)
 return Object.keys(plan.reps).map(k=>words[k][0])
}
const known=word('often',0,5.3),rare=word('obelisk',1000,2.1),unknown=word('oxzylith',1400,0)
const weak=word('older',0,4,['i',50,100,9])
assert.deepEqual(test([weak,rare]),['obelisk'])
assert.deepEqual(test([word('air',0,5,null),rare]),['obelisk'])
assert.deepEqual(test([known,rare]),['often'])
assert.deepEqual(test([known,rare],100),['obelisk'])
assert.deepEqual(test([known,unknown],100),['oxzylith'])
assert.deepEqual(test([known,unknown],100,0),[])
assert.deepEqual(test([known,rare,unknown],100,100,0),['often','obelisk','oxzylith'])
const p={1:50,91:100}
assert(repeatChance(known,p,2)<.5)
assert(repeatChance(unknown,p,2)>repeatChance(rare,p,2))
assert.equal(repeatChance(unknown,{1:50,91:0},2),.5)
assert.equal(repeatChance(unknown.slice(0,11),p,2),.5)
console.log('11 repeat checks passed')

// The candidate remains identifiable after a tape loop relocates into the vowel.
const both=word('emergent',0,3.15)
both[12][1].push([4,'mɜ',100,80,40])
const params=Object.assign(MeltLayers.baseMix.slice(),{1:40,75:15,84:100,85:1,91:100})
const eng=new Engine(24000)
eng.set({seed:1,params});eng.ev=[both]
const plan=inspect=>makePlan(eng,[both],{duration:1},null,0,new Set(),false,{inspect})
const traced=plan(true),draw=traced.odds[0]
assert.deepEqual(traced.reps,plan(false).reps)
assert.equal(traced.reps[0][0],7)
assert(draw.pair[0]!==7&&draw.roll<draw.adjusted)
assert(Math.abs(draw.word-(1-.6*.85))<1e-10)
assert.equal(draw.wordAdjusted,1-(1-repeatChance(both,params,2))*(1-repeatChance(both,params,4)))
const L=MeltLayers,old={rate:90,comma:100,ending:-3,vowel:75,asideTone:-1}
const bypass=L.effective(old,params,[2]).design
assert(!L.order.includes(2)&&L.validLayer(2))
assert.equal(bypass.rate,100)
assert(!bypass.comma&&!bypass.ending&&!bypass.asideTone)
assert.equal(bypass.vowelMax,75)
assert.equal(bypass.sentenceTimeMax,100)
assert.equal(L.effective(old,params,[]).design.asidePitch,-1)
assert.equal(L.effective({...old,commaTime:192},params,[3]).design.commaTime,100)
assert.equal(L.effective(old,params,[0]).design.ending,0)
assert(L.keyset(0).includes('ending')&&L.keyset(0).includes('reset'))
assert(L.keyset(3).includes('rate')&&!L.keyset(3).includes('lengthen'))
console.log('PASS: per-word candidate odds and layer migration')

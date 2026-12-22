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

// A directed syllable has one probability draw, independent of the candidate
// filter, vowel tape relocation, word frequency and other automatic hits.
const mark={word:'tiny',syllable:1,chance:100}
const targeted=(chance=100,{seed=17,muted=false,dry=false,here,auto=100,syllable=1,inspect=true}={})=>{
 const words=[word('one',0,1),word('Tiny!',400,6),word('tiny',800,6),word('tinier',1200,1)]
 for(const [i,m] of words.entries()){
  m[14]=i+1024
  m[12][3]=[['taɪ',0,175],['ni',175,100]]
 }
 const e=new Engine(24000)
 const p=Object.assign(L.baseMix.slice(),{1:auto,4:6,81:30,82:90,84:100,85:1,86:+muted,91:100})
 e.set({seed,params:p});e.ev=words
 return makePlan(e,words,{duration:2},null,0,new Set(),dry,
  {here,wordStutters:[{...mark,chance,syllable}],inspect})
}
const hits=targeted()
assert.deepEqual(Object.keys(hits.reps),['1','2'])
assert.deepEqual(hits.reps[1],[8,'ni',175,100,0,true,0])
assert.equal(hits.odds[1].chance,100)
assert.deepEqual(hits.reps,targeted(100,{inspect:false}).reps)
assert.deepEqual(targeted(0).reps[1],undefined)
assert.deepEqual(targeted(100,{muted:true}).reps,{})
assert.deepEqual(targeted(100,{dry:true}).reps,{})
assert.deepEqual(targeted(100,{auto:0,syllable:2}).reps,{})
const here=new Map([[1025,{...mark,syllable:0}]])
assert.deepEqual(Object.keys(targeted(0,{here,auto:0}).reps),['1'])
assert.equal(targeted(100,{here}).reps[1][1],'taɪ')
assert.equal(targeted(100,{here}).reps[2][1],'ni')
assert.deepEqual(targeted(35),targeted(35))
const tally=Array.from({length:1000},(_,seed)=>Object.keys(targeted(35,{seed,auto:0}).reps).length).reduce((a,b)=>a+b)
assert(tally>600&&tally<800)
assert.equal(L.stutterWord('“TINY,”','en'),'tiny')
assert.equal(L.stutterWord('IŞIK.','tr'),'ışık')
assert(L.validWordStutters([mark]))
for(const bad of [null,{},[null],[mark,mark],[{...mark,chance:101}],[{...mark,chance:-1}],[{...mark,syllable:.5}],[{...mark,word:'two words'}],[{...mark,anchor:1}]])assert(!L.validWordStutters(bad))
assert.deepEqual(L.effective({wordStutters:[mark]},params,[]),L.effective({},params,[]))
console.log('PASS: directed syllables, single probability draw, spacing, bypass and validation')

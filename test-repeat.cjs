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

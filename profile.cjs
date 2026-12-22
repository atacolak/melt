'use strict'
// Resolve a saved character using precisely the editor's layer bypass rules.
const {MeltLayers:L}=require('./web/shared.js')
const p=JSON.parse(require('fs').readFileSync(0,'utf8'))
const n=L.voices.length+(p.language==='tr'?1:0)
const id=[...L.voices,'Nisan'].indexOf(p.voice)
const finite=v=>Number.isFinite(v)&&Math.abs(v)<1e8
if(id<0||id>=n||!Array.isArray(p.values)||p.values.length!==L.baseMix.length||
   !p.values.every(finite)||!p.synthesis||!Number.isSafeInteger(p.seed)||
   !Array.isArray(p.phones)||!p.phones.every(v=>typeof v==='string')||
   ![0,1,2].includes(+p.restricted)||!Array.isArray(p.muted)||
   !p.muted.every(L.validLayer)||!L.validWordStutters(p.synthesis.wordStutters,p.language))throw Error('Invalid voice')
const {values,design}=L.effective(p.synthesis,p.values,p.muted)
if(design.weights&&design.weights.length!==n)throw Error('Invalid timbre sources')
process.stdout.write(JSON.stringify({voiceIndex:id,design,settings:{
 values,seed:p.seed,restricted:+p.restricted,phones:p.phones,
 language:p.language,wordStutters:p.synthesis.wordStutters
}}))

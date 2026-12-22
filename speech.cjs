'use strict'
// Same 24 kHz channel pair, event planner and effect chain as the editor.
const Engine=require('./web/engine.js')
const {makePlan,planReading}=require('./web/shared.js')
function synth(input){
const split=input.indexOf(10)
// Planning requests carry only JSON. Audio requests have a header and PCM.
if(split<0)return Buffer.from(JSON.stringify(planReading(JSON.parse(input).reading)))
const [ev,profile]=JSON.parse(input.subarray(0,split))
const samples=input.subarray(split+1),frames=samples.length/4
const left=new Float32Array(frames),right=new Float32Array(frames)
for(let i=0;i<frames;i++){
 left[i]=samples.readInt16LE(4*i)/32768
 right[i]=samples.readInt16LE(4*i+2)/32768
}
const engine=new Engine(24000)
engine.set({params:profile.values,seed:profile.seed})
engine.ev=ev
const plan=makePlan(engine,ev,{duration:frames/24000},null,profile.restricted,new Set(profile.phones),false,profile)
engine.set({left,right,ev,plan,running:true})
engine.once=true
let pcm=[],size=0
while(engine.running&&engine.pos<frames){
 let v=new Float32Array(128)
 engine.render([v])
 let count=128-Math.max(0,Math.min(127,Math.floor(engine.pos-frames)))
 let b=Buffer.allocUnsafe(count*2)
 for(let j=0;j<count;j++)b.writeInt16LE(Math.max(-1,Math.min(1,v[j]))*32767,2*j)
 pcm.push(b);size+=b.length
 if(size>15000000)throw Error('Speech limit')
}
return Buffer.concat(pcm)
}
let pending=Buffer.alloc(0),needed=0
process.stdin.on('data',chunk=>{
 pending=Buffer.concat([pending,chunk])
 if(!needed&&pending.length>=4){needed=pending.readUInt32LE();pending=pending.subarray(4)}
 // The worker submits only one request at a time.
 if(needed&&pending.length>=needed){
  const pcm=synth(pending.subarray(0,needed))
  pending=pending.subarray(needed);needed=0
  const header=Buffer.alloc(4);header.writeUInt32LE(pcm.length)
  process.stdout.write(header);process.stdout.write(pcm)
 }
})

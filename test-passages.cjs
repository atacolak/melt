'use strict'
const assert=require('node:assert/strict')
const {planReading,planBook}=require('./web/shared.js')
const texts=['Signal received. What next?', 'Dr. Lee sent 3.14 notes. Go.', 'A "two. part" quote.', 'Open https://example.org/path. Please.', 'One.\n\nTwo.\r\nThree.\nFour?', 'Geldi mi?\n\nBekle.\nŞimdi sesini duyuyorum.']
for(const t of texts)assert.deepEqual(planReading(t).map(p=>p.text),[t.replace(/\s+/g,' ')])
for(const t of ['The lights are on.\n'.repeat(40)+'Go.', 'We will be waiting, '.repeat(22)+'yes.', 'Something worth knowing.\n\n'.repeat(23), 'We breathe and walk and talk '.repeat(31)]){
 const parts=planReading(t)
 assert.ok(parts.length>1&&parts.every(p=>p.text.length>=100&&p.text.length<=280))
 assert.equal(parts.map(p=>p.text).join(' '),t.trim().replace(/\s+/g,' '))
 assert.equal(new Set(parts.map(p=>p.anchor)).size,parts.length)
}
const long='A single thought, with no easy break in the middle '.repeat(5)
const orphan='This is the last line.'
assert.ok(planReading(long+'\n\n'+orphan).every(p=>p.text.length>=100))
const a='She lingers by the door. '.repeat(7).trim()
assert.deepEqual(planReading(a+'\n\n'+a).map(p=>p.p),[false,true])
assert.deepEqual(planReading(' ... \n !!! '),[])
const book=planBook([{section:'one',text:'A.'},{section:'one',text:'B.'},{section:'two',text:'C.'}])
assert.deepEqual(book.map(p=>p.text),['A. B.','C.'])
const src=require('./examples/english.json')
assert.equal(planBook(src).map(x=>x.text).join(' '),src.map(x=>x.text).join(' '))
console.log('PASS: one shared reading policy, continuous text, intact chapters')

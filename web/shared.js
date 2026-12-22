function ui(tr,eng){if(typeof fixedLabels!=='undefined'&&typeof captureWords!=='undefined'&&captureWords){pairedLabels.set(tr,[tr,eng]);pairedLabels.set(eng,[tr,eng])}return typeof document!=='undefined'&&document.documentElement.lang==='en'?eng:tr}
const $=id=>document.getElementById(id),defaults=[14,4,115,27,4,390,28,6,55,77,0,83,10,8,0,5,4,38,11,5,178,97,8,2,70,35,33,220,600,-3,62,2,80,0,390,2,1,0,0,0,1,1,0,0,0,16,0,22,4,115,19,77,220,33,1.5,0,0],raw=defaults.map((v,i)=>i===21?100:i===17?38:i===20?178:0)
defaults.push(...defaults.slice(10,23),1);raw.push(...raw.slice(10,23),1)
defaults.push(12,26,0,0,0,0,0,250,650,320,0,0);raw.push(...Array(12).fill(0))

defaults.push(0,0,0,0);raw.push(0,0,0,0) // closing pair, tape percentage, vowel targeting
// 87 minimum tours (0 = legacy fixed count), 88 strength gate,
// 89 post-output tape, 90 muted vowel bitset. Append only for saved voices.
defaults.push(0,0,0,0);raw.push(0,0,0,0)
defaults.push(0);raw.push(0) // 91: word rarity weight for repeat candidates
const vowelNames=['æ','ɑ','ɔ','ʌ','ɛ','ɪ','i','u','ʊ','ɜ','ɒ','e','o','a','aɪ','eɪ','aʊ','oʊ','ɔɪ','ɯ','ø','y','œ','ɨ']
const vowelBit=v=>{let i=vowelNames.indexOf(v);return i<0?0:1<<i}
function pairs(m){
 let b=m[3]?[[m[3],m[7],0,m[4],m[8]]]:[]
 return b.concat(m[12]?.[1]||[])
}

function weightedChance(q,z,amount){
 if(!z||!amount||q<=0||q>=1)return q
 return q/(q+(1-q)*Math.exp((z-4)*amount/100))
}
function likelihood(m,p){return weightedChance(p[25]/100,m[12]?.[0],p[73])}
// Missing metadata stays neutral. A word absent from the
// frequency table is a rare candidate, not a missing frequency field.
function repeatZipf(m){
 const z=m[12]?.[0]
 return z===0&&/^\p{L}+(?:['’\-]\p{L}+)*$/u.test(m[0].replace(/^[^\p{L}0-9]+|[^\p{L}0-9]+$/gu,''))?1:z
}
const repeatIndex=[0,0,1,74,75,76,83]
function repeatChance(m,p,g){
 return weightedChance(p[repeatIndex[g]]/100,repeatZipf(m),p[91])
}
// Stored rules use a complete spoken token. An occurrence is identified
// separately by its position in this script, never by a visible substring.
function stutterWord(text,lang){
 return text.normalize('NFC').replace(/’/g,"'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu,'').toLocaleLowerCase(lang==='tr'?'tr':'en')
}
function validWordStutters(rules,lang){
 if(rules===undefined)return true
 const seen=new Set()
 return Array.isArray(rules)&&rules.length<=32&&rules.every(r=>{
  if(!r||typeof r.word!=='string'||!r.word||r.word.length>64||/[\s\p{C}]/u.test(r.word)||Object.keys(r).length!==3||
   r.word!==stutterWord(r.word,lang)||seen.has(r.word)||!Number.isInteger(r.syllable)||
   r.syllable<0||r.syllable>63||!Number.isInteger(r.chance)||r.chance<0||r.chance>100)return false
  seen.add(r.word);return true
 })
}
function makePlan(e,meta,track,region,restricted,phones,dry,trial,cycling){
 const original=e.p
 let p=e.p,reps={},odds={},skipped=[],echo=[],eligiblePairs=0,last=trial?.previous??-1e8,prev=-1e8
 function add(i,at,from,end,label){
  let start=from+(p[37]===5?0:p[39]),len=p[37]===5?end-start:Math.min(end-start,p[28]*(1-e.chance(i,639)*p[38]/100))
  if(len<1||at-prev<p[54]*1000)return
  echo.push({at,start,end:start+len,label,stress:!!meta[i]?.[5],delay:e.sample(i,987,p[52],p[27]),level:e.sample(i,988,p[53],p[26])});prev=at
 }
 if(!dry)meta.forEach((m,i)=>{
  if(trial?.wordParams)p=e.p=trial.wordParams(i)
  const here=trial?.here?.get(m[14])
  const rules=trial?.wordStutters
  const word=(here||rules?.length)?stutterWord(m[0],trial.language):''
  const pin=here?.word===word?here:rules?.find(r=>r.word===word)
  if(pin&&!p[86]){
   // A miss is silence for this token, never a second roll by the automatic layer.
   const span=m[12]?.[3]?.[pin.syllable],roll=e.chance(i,38429)
   if(span&&span[2]>0&&roll*100<pin.chance){
    reps[i]=[8,...span,0] // Preserve the syllable onset in both tape and repeat modes.
    if(trial?.inspect)odds[i]={pin:true,here:pin===here,chance:pin.chance,roll}
   }
  }else if(!p[86]&&!/\d/.test(m[0])){
   let options=[],miss=1,adjustedMiss=1
   pairs(m).forEach((pair,j)=>{
    const [g,ph]=pair
    if(restricted&&phones.has(ph)!==(restricted===1))return
    const base=p[repeatIndex[g]]/100,adjusted=repeatChance(m,p,g)
    const roll=e.chance(i,155+j*183)
    if(trial?.inspect){miss*=1-base;adjustedMiss*=1-adjusted;if(adjusted>0)eligiblePairs++}
    if(roll<adjusted)options.push({pair,base,adjusted,roll})
   })
   if(options.length){
    const chosen=options[Math.floor(e.chance(i,328)*options.length)]
    reps[i]=chosen.pair.slice()
    // Keep the source draw even when the tape moves into a vowel.
    // Word odds describe eligibility before vowel and spacing gates.
    if(trial?.inspect)odds[i]={...chosen,word:1-miss,wordAdjusted:1-adjustedMiss,
     zipf:repeatZipf(m),unknown:m[12]?.[0]===0,bias:p[91],tape:p[84]}
   }
  }
  if(!p[26]||e.chance(i,777)>=likelihood(m,p))return
  if(p[37]===5){add(i,m[1],m[1],m[2],m[0]);return}
  let [name,t,z]=m,stop=m[6]?.[0]||z
  if(p[37]<=1&&(m[6]||i===meta.length-1)&&stop>t+60)add(i,p[37]?t:stop,t,stop,name)
  if(p[37]===2&&m[5]&&z-t>=120)add(i,t,t,Math.min(stop,track.duration*1000),name)
  if(p[37]===3&&(!i||meta[i-1][6]))add(i,t,t,t+p[28],name)
 })
 p=e.p=original
 if(!dry&&p[37]===4&&region&&e.chance(0,777)*100<p[25]&&p[26])add(0,region[0]*1000,region[0]*1000,region[1]*1000,'A–B')
 if(!dry&&!p[86]&&trial?.force==='syll'&&trial.pick!=null&&cycling)reps[trial.pick]=pairs(meta[trial.pick])[0]
 if(!dry&&trial?.force==='listenEcho'&&cycling&&region&&p[37]!==4&&!echo.some(v=>v.at>=region[0]*1000&&v.at<region[1]*1000)){
 let m=meta.find(q=>q[1]>=region[0]*1000&&q[2]<=region[1]*1000)||meta[0];echo.push({at:m[1],start:m[1],end:Math.min(m[1]+p[28],m[2]),label:m[0],delay:p[27],level:p[26]});echo.sort((a,b)=>a.at-b.at)
 }
 // Preserve the original draws and word spacing. Moving the slice must
 // not silently reroll a different sequence when auditioning one setting.
 let winners=[], conflicts=[]
 for(let k in reps){
  let i=+k,b=reps[k];if(!b){delete reps[k];continue}
  if(trial?.wordParams)p=e.p=trial.wordParams(i)
  let v=e.grain(i,b)
  if(p[85]&&v.tape&&b[0]!==8){
   let core=meta[i][12]?.[2]
   if(!core){delete reps[k];continue}
   let [vowel,off,len,loss]=core
   let muted=p[90]&vowelBit(vowel),limit=[Infinity,6,3][p[88]||0]
   if(muted||loss>limit){
    skipped.push({i,vowel,loss,muted:!!muted});delete reps[k];continue
   }
   b=reps[k]=[7,vowel,off,len,len/2]
   v=e.grain(i,b)
  }
  b[5]=v.tape;b[6]=v.tape?v.skip/24:0
  let trigger=meta[i][1]+b[2]+b[6]
  // Only audible winners may occupy the gap. An excluded vowel
  // must never lock out the next word. Resolve collisions locally.
  const prev=winners.at(-1)
  const gap=p[4]*1000
  // Direct placements displace nearby automatic hits. Two deliberate marks
  // can be adjacent. A normal candidate cannot displace either one.
  const direct=b[0]===8
  if(!direct&&trigger-last<gap){conflicts.push(i);delete reps[k];continue}
  if(prev&&trigger-prev.trigger<gap&&!(direct&&prev.direct)){
   const preferRare=p[91] && (repeatZipf(meta[i])||4)<prev.z && e.chance(i,798)<p[91]/100
   if(!direct&&(prev.direct||!preferRare)){conflicts.push(i);delete reps[k];continue}
   conflicts.push(prev.i);delete reps[prev.i];winners.pop()
  }
  winners.push({i,trigger,direct,z:repeatZipf(meta[i])||4})
 }
 for(let [k,b] of Object.entries(reps)){
  if(trial?.wordParams)p=e.p=trial.wordParams(+k)
  const i=+k,v=e.grain(i,b)
  if(v.phantom){
   let at=meta[i][1]+b[2],start=at+v.skip/24
   echo.push({at,start,end:start+v.length/24,single:true,label:ui("Hayalet /","Ghost /")+b[1]+'/',delay:e.sample(i,737,p[78],p[79]),level:e.sample(i,738,p[53],p[26])})
  }
 }
 echo.sort((a,b)=>a.at-b.at)
 e.p=original
 return {reps,echo,skipped,conflicts,odds,eligiblePairs}
}

const MeltLayers=(()=>{
const voices=["Kore","Onyx","Heart","Echo","Emma","George","Sarah","Sky","Michael","Alice","Lewis","Bella","Nova","Fenrir"],codec=/^p\d+$/
const articulationRanges=['vowel','commaVowel','endVowel','listVowel','asideVowel','asidePitch']
const timingRanges=['commaTime','sentenceTime','numberTime','paragraphTime']
const buildGroups=()=>[
[ui("Perde","Pitch"),ui("Konuşurken ton ne zaman değişsin?","When should the pitch change?"),ui("Basamak, ana vurgudan önce hece varsa kelimeyi iki tona böler. İki ucu eşitleyerek sabit bir sıçrama da seçebilirsin.","A step can occur before the main stress when there is a preceding syllable."),[
[ui("Basamak","Step"),{scope:5,follow:100,span:14,jump:-4,jumpMax:-4}],[ui("Değişken","Variable"),{scope:5,follow:100,span:14,jump:-8,jumpMax:5,stepChance:65}],[ui("Kelime","Word"),{scope:3,follow:90,span:15}],[ui("Hece","Syllable"),{scope:4,follow:90,span:15}],[ui("Cümle","Sentence"),{scope:1,follow:90,span:15}],[ui("Düz · 165 Hz","Flat · 165 Hz"),{center:165,span:0,follow:0,scope:0}],['Model',{span:100}]],[
['ending',ui("Duraktan önce ton","Pitch before pause"),-7,7,0,' st',ui("Duraktan önceki son sesli bölümde seçilen aralığa kayar. 0 değişimi kapatır.","Bend the last voiced sound into the break. Listen to the end of the word before punctuation.")],
['reset',ui("Duraktan sonra ton","Pitch after pause"),-7,7,0,' st',ui("Aynı pasajda sonraki söz seçilen tonda başlar, kendi perdesine döner.","Restart the next phrase above or below its pitch, then settle. Needs speech after the break in this take.")],
['questionScope',ui("Soru tonlaması","Question tone"),[ui("Kapalı","Off"),ui("Tüm sorular","All questions"),ui("Virgülden sonra","After a comma"),ui("Virgülsüz sorular","Without a comma"),ui("Evet / hayır (EN)","Yes / no (EN)")],1,ui("Soru işaretinden önceki son kelimeyi işler. Virgül için aynı cümlede ve pasajda virgül arar.","Shape the last word before a question mark. Comma rules look within this sentence and passage.")],
['questionChance',ui("Uygulama şansı","Probability"),0,100,100,'%',ui("Her uygun soru için ayrı karar. Aynı pasaj ve desenle karar sabit kalır. %0 tasarımdaki olağan tonu korur.","One repeatable draw per eligible question and passage. At 0% the normal pitch design plays.")],
['questionShape',ui("Soru eğrisi","Question shape"),[ui("Yüksel","Rise"),ui("Basamak","Step"),ui("Yüksel ve dön","Rise and settle")],0,ui("Yüksel tizde biter. Basamak iki nota arasında geçer. Yüksel ve dön kelimenin içinde tepe yapar.","Rise finishes high. Step shifts between two notes. Rise and settle peaks inside the word.")],
['questionLift',ui("Yükselme","Lift"),0,9,4,' st',ui("Başlangıç notasından itibaren yarım ses. Tavan etkinse artış sınırlanır. 0 hareketi kapatır.","Semitones above the starting note, subject to the ceiling. Zero bypasses the gesture.")],
['questionMs',ui("Hareket süresi","Gesture length"),75,550,250,' ms',ui("Son kelimenin sesli kısmında en fazla bu süre kullanılır. Kelime veya durak uzamaz.","Use up to this much of the final word’s voiced ending. Word and pause lengths stay the same."),25],
['limitPitch',ui("Üst sınır","Pitch limit"),[ui("Kapalı","Off"),ui("Açık","On")],0,ui("Sentezin ve osilatörün temel frekansını sınırlar. Sürelere, tiz ünsüzlere ve harmoniklere dokunmaz.","Caps the synth and oscillator fundamentals without cutting the audio or filtering consonants and harmonics.")],
['pitchCeiling',ui("Tavan","Ceiling"),75,490,230,' Hz',ui("Sadece daha yüksek notaları bu değere indirir. Başlangıç için 230 Hz dene.","Only higher notes are lowered to this value. Try 230 Hz as a starting point.")],
['span',ui("Doğal tonlama","Natural inflection"),0,155,100,'%',ui("Azaltınca ses seçilen nota çevresinde düzleşir. %100 modelin melodisini korur ve basamak etkisi kaybolur. %100 üstünde hareketler büyür.","Reduce to flatten pitch around the local note. At 100% the original contour is retained.")],
['center',ui("Sabit perde","Fixed pitch"),75,320,165,' Hz',ui("Yükseltince konuşma incelir. Otomatik merkez %100 iken bu değerin etkisi yoktur.","Raise for a higher voice. Automatic centring can override this value.")],
['scope',ui("Merkez nerede değişsin?","Pitch centre"),[ui("Pasaj","Passage"),ui("Cümle","Sentence"),ui("Virgül grubu","Comma group"),ui("Kelime","Word"),ui("Hece","Syllable"),ui("Basamak","Step")],0,ui("Kelime ve hece kendi ses yüksekliklerini bulur. Basamak, uygun kelimede ilk vurguyla birlikte ikinci bir perdeye geçer.","Word and syllable modes set a local pitch centre for each unit.")],
['stepChance',ui("Basamak şansı","Step probability"),0,100,100,'%',ui("Her uygun kelime için ayrı bir çekiliş. %50, uzun vadede her iki uygun kelimeden yaklaşık birinde basamak demek.","Each eligible word gets an independent draw.")],
['stepSeed',ui("Ton deseni","Pitch pattern"),0,2147483647,0,'',ui("Yeni sayı, sıçrayacak kelimeleri ve adımlarını değiştirir. Tekrar desenini etkilemez.","Changing the seed moves pitch steps without changing the repeat pattern.")],
['jumpMax',ui("En yüksek adım","Highest step"),-8,8,-4,' st',ui("Üst sınır.","Upper limit.")],
['jump',ui("En düşük adım","Lowest step"),-8,8,-4,' st',ui("Eksi değer kalınlaştırır, artı inceltir. İki uç eşitse seçilen kelimelerde hep aynı adım uygulanır.","Negative steps lower pitch. Positive steps raise it.")],
['follow',ui("Otomatik merkez","Auto centre"),0,100,0,'%',ui("%100 iken model her bölümün perdesini kendi bulur. Azaltınca tüm bölümler sabit perdeye yaklaşır.","At 100% the model sets the pitch centre for each group.")],
['landing',ui("Son kelimeyi tut","Hold last word"),0,100,0,'%',ui("Nokta ve ünlemden önceki kelimeyi kendi merkezine yaklaştırır. %100’de basamak ve doğal kayma durur. Soru ve virgüle dokunmaz.","Sustain the pitch of the last word before a full stop or exclamation mark.")],
['drift',ui("Yavaş dalgalanma","Slow drift"),0,250,0,' ct',ui("Artırınca ses yaklaşık 4 saniyede bir yükselip alçalır. 100 cent bir yarım ses eder.","Pitch rises and falls roughly every four seconds. 100 cents = one semitone.")]]],
[ui("Hareket","Motion"),ui("Ton değişince ses nasıl yetişsin?","How should the voice approach a new note?"),ui("Kesik yeni tona doğrudan geçer. Kayarak geçişte önceki tonu kısa bir süre daha duyarsın.","Cut jumps straight to the new note. Glide carries the previous pitch across the boundary."),[
[ui("Kesik","Cut"),{carry:0}],[ui("Kayarak","Glide"),{carry:100,inertia:55,down:10,up:24}],[ui("Askıda","Suspend"),{carry:100,up:100,down:7,inertia:23,release:55}],[ui("Atalet","Inertia"),{carry:90,inertia:105,overshoot:38,release:100}],[ui("Notalara yuvarla","Snap to notes"),{stairs:300,hyst:55}]],[
['carry',ui("Önceki tonu taşı","Carry pitch"),0,100,0,'%',ui("Önceki kelimenin tonunu yenisine taşır. Geçiş anlıksa etkisi kaybolabilir. Kelime içindeki basamak keskin kalır.","Carry some of the previous word’s pitch into the next transition.")],
['inertia',ui("Geçiş süresi","Transition time"),0,260,0,' ms',ui("Büyük değerlerde perde yeni hedefe geç ulaşır. Düz bir tonda başlangıç ve hedef aynıysa etkisi olmaz.","Longer transitions reach the target more gradually.")],
['up',ui("Yükselme hızı","Rise speed"),0,150,0,' st/s',ui("Küçük pozitif değerler inceye geçişi yavaşlatır. Sıfır hız sınırını kaldırır.","Small positive values slow upward movement. Zero removes the limit.")],
['down',ui("Alçalma hızı","Fall speed"),0,150,0,' st/s',ui("Küçük pozitif değerler kalına geçişi yavaşlatır. Sıfır hız sınırını kaldırır.","Small positive values slow downward movement. Zero removes the limit.")],
['stairs',ui("Nota aralığı","Note interval"),0,600,0,' ct',ui("Merkezin çevresindeki hareketleri notalara yaklaştırır. 100 cent bir yarım ses. Perde zaten merkezdeyse duyulmaz.","Snap motion around the local centre to this interval in cents.")],
['hyst',ui("Notayı tut","Hold note"),0,300,0,' ct',ui("Artırınca küçük perde değişimlerini görmezden gelir. Yeni notaya geçmek zorlaşır.","Ignore smaller pitch deviations before changing notes.")],
['overshoot',ui("Hedefi aş","Overshoot"),0,60,0,'%',ui("Artırınca ses, yükselirken veya alçalırken hedefi biraz geçip geri gelebilir.","Allow the pitch to move beyond its target before settling.")],
['release',ui("Geri dönüş süresi","Return time"),0,500,0,' ms',ui("Artırınca sıra dışı bir tondan normal perdeye dönüş uzar.","Increase for a slower return to the intended pitch.")]]],
null, // Retired slot 2. Keep the other saved layer IDs stable.
[ui("Söyleyiş","Articulation"),ui("Kelimeler ne kadar belirgin olsun?","How distinct should words be?"),ui("Ünlü süresi değişince Kokoro tonlamayı yeni ritme göre hesaplar. Sesleri ayırt et ayarı ise süreleri korur.","Changing vowel length makes Kokoro recompute intonation. Phonetic detail keeps timing intact."),[],[
['rate',ui("Okuma hızı","Reading speed"),70,135,100,'%',ui("Konuşma seslerini değiştirir. Noktalama model süresini kullanır.","Scale speech durations independently of punctuation timing.")],
['commaTime',ui("Virgül","Comma"),0,300,100,'%',ui("Virgül, iki nokta veya noktalı virgül ve ardından gelen ayırıcının model süresi.","Scale the model time for a comma, colon or semicolon and its separator.")],
['sentenceTime',ui("Cümle","Sentence"),0,300,100,'%',ui("Modelin noktalama ve ayraç süresini ölçekler. Çok uzatınca arada ses oluşabilir.","Scale the predicted stop and separator. Large changes can introduce a voiced sound.")],
['numberTime',ui("Sayı dizisi","Number list"),0,300,100,'%',ui("En az üç sayılık virgüllü dizilerdeki ayırıcıları ölçekler.","Scale the separators between three or more comma-separated numbers.")],
['paragraphTime',ui("Paragraf","Paragraph"),0,300,100,'%',ui("Yeni satırdan önceki son noktalama için kullanılır. 100–100 cümle ayarını korur.","Scale the last punctuation before a new paragraph. 100–100 keeps sentence timing.")],
['naturalEnd',ui("Pasaj sonu","Passage ending"),[ui("Cümle ayarı","Sentence timing"),ui("Model süresi","Model timing")],0,ui("Son noktalama işaretini modelin öngördüğü sürede bırakır. Özel paragraf ayarı önceliklidir.","Keep the final stop at its predicted duration. An explicit paragraph range takes precedence.")],
['quietMs',ui("Cümle arası ek süre","Extra sentence pause"),0,800,0,' ms',ui("Sentezden sonra uygun bir sessiz noktada bekler. Sessizlik yoksa ek süre uygulanmaz.","Wait at a quiet point after synthesis. Skip the pause if there is no quiet interval.")],
...timingRanges.map(k=>[k+'Max',k,0,300,100,'%']),
['detail',ui("Sesleri ayırt et","Phonetic detail"),0,100,100,'%',ui("%0’da fonetik ayrıntılar ortalamaya iner. İlk yarıda %0–1 arasını ince ayarlarsın. %100 modelin tüm ayrıntılarını korur.","0% blends phonetic features towards their mean. The first half of this dial covers 0–1%. 100% keeps all detail.")],
['memory',ui("Sesleri kaynaştır","Blend sounds"),0,130,0,' ms',ui("Artırınca komşu sesler birbirine karışır. Fazlası ünsüzleri bulanıklaştırabilir.","Blend adjacent sounds. Too much can blur consonants.")],
['n',ui("Modelin seviye hareketi","Model dynamics"),0,100,100,'%',ui("Azaltınca modelin N sinyalindeki değişimler düzleşir. Bu ayar ses yüksekliğini doğrudan kontrol etmez.","Reduce variation in the model’s N signal. Output gain is independent.")],
['vClass',ui("Hangi ünlüler?","Vowel selection"),[ui("Her kesitte tek ünlü","One per segment"),ui("Vurgulu hecelerin ünlüleri","Stressed vowels"),ui("Her kelimenin ilk ünlüsü","First vowel of each word"),ui("Her kelimenin son ünlüsü","Last vowel of each word"),ui("Bütün ünlüler","All vowels")],1,ui("Seçim, yazıdaki harflere değil duyulan seslere göre yapılır.","Selection follows pronounced sounds and stress markers.")],
['commaVowel',ui("Virgül öncesi","Before a comma"),-60,200,0,'%',ui("Virgül, noktalı virgül ve iki noktadan önceki son ünlü. İki uç da 0 ise genel kural geçerlidir.","Last vowel before a comma, semicolon or colon. Two zeros inherit the general rule.")],
['endVowel',ui("Cümle sonunda","Sentence ending"),-60,200,0,'%',ui("Nokta, ünlem ve sorudan önceki son ünlü. Soru eğrisi bu yeni süreyi izler.","Last vowel before a full stop, exclamation or question mark. The question contour follows the new timing.")],
['listVowel',ui("Sayı dizisinde","Number list"),-60,200,0,'%',ui("Sayı dizilerinde virgülden önceki son ünlü. 0–0 virgül ayarını kullanır.","Final vowel before a comma in a number series. Two zeros inherit the comma rule.")],
['asideVowel',ui("Ara söz ünlüleri","Aside vowels"),-60,200,0,'%',ui("Açan ve kapatan virgülden önceki ünlülere ayrı oran seçilir. Sessizlik eklenmez. 0–0 virgül ayarını kullanır.","Draw independently for the last vowel before each of the two commas. No added silence. Two zeros inherit the comma rule.")],
['asidePitch',ui("Ara söz perdesi","Aside pitch"),-6,6,0,' st',ui("Her ara söz için bu aralıktan tek bir perde farkı seçilir. Yalnızca içerideki sesli bölüm kayar.","One interval per detected English aside, applied to its voiced frames only.")],
...articulationRanges.map(k=>[k+'Max',k,k==='asidePitch'?-6:-60,k==='asidePitch'?6:200,0,k==='asidePitch'?' st':'%']),
['vowel',ui("Ünlülerin süresi","Vowel length"),-60,200,0,'%',ui("%0 modelin süresini korur. −%25 kısaltır, +%75 süreyi 1,75 ile çarpar. Her ünlüye ayrı oran seçilir ve süre 25 ms adımına yuvarlanır.","0% keeps the model duration. −25% shortens it, +75% multiplies it by 1.75. Each selected vowel gets one draw, rounded to 25 ms.")]]],
[ui("Füzyon","Fusion"),ui("Sesin ritmi ve tınısı","Rhythm and timbre"),ui("Ritim kaynağı hece sürelerini ve tonlamayı yönlendirir. Alttaki yüzdeler yalnızca tınıyı karıştırır.","The rhythm donor sets timing and intonation. Weights below mix only timbre."),[],[]],
[ui("Titreşim","Vibration"),ui("Makine tonu nasıl izlesin?","How should the machine follow pitch?"),ui("Yeşil çizgi makinenin perdesi. Tonu kaydırdığında kelimeler ve ana ses yerinde kalır.","The green trace is machine pitch. Moving it leaves the original words in place."),[
[ui("Tonu izle","Follow pitch"),{autoOsc:1,pull:85,oscEarly:0,oscLate:0,oscMin:0,oscMax:0,oscChance:100,oscHold:0}],
[ui("Geriden","Lag"),{autoOsc:1,pull:85,oscEarly:60,oscLate:140,oscMin:0,oscMax:0,oscChance:100,oscHold:0}],
[ui("Önden","Lead"),{autoOsc:1,pull:85,oscEarly:-120,oscLate:-45,oscMin:0,oscMax:0,oscChance:100,oscHold:0}],
[ui("Aralıklı","Intermittent"),{autoOsc:1,pull:85,oscEarly:0,oscLate:0,oscMin:0,oscMax:0,oscChance:100,oscHold:100}],
[ui("Değişken","Variable"),{autoOsc:1,pull:85,oscEarly:-75,oscLate:110,oscMin:-4,oscMax:3,oscChance:52,oscHold:0}],
[ui("Sabit","Fixed"),{autoOsc:0,pull:100,root:165}]],[
['p11',ui("Makine payı","Machine mix"),0,100,0,'%',ui("%0 modelin ürettiği ses. Artırınca yeniden sentezlenen makine kanalı öne çıkar. Bu kanalda da konuşmanın ayrıntıları korunur.","0% plays the model alone. Raise to mix in the resynthesised channel.")],
['breath',ui("Fısıltı","Whisper"),0,100,0,'%',ui("Artırınca düzenli titreşim yerini havaya bırakır. %100’de makine kanalında belirgin bir nota duyulmaz.","Replace periodic voicing with air. At 100% the machine channel has no clear note.")],
['autoOsc',ui("Makine merkezi","Machine centre"),[ui("Sabit","Fixed"),ui("Tonu izle","Follow pitch")],0,ui("Tonu izle, her kelime veya basamak için sentez perdesinin ortanca değerini alır. Makine payı sıfırsa duyulmaz.","Follow uses the median pitch for each word or step. Turn up the machine mix to hear it.")],
['oscRatio',ui("Frekans çarpanı","Frequency ratio"),50,200,100,'%',ui("Oran, takip edilen perdeye uygulanır. ½× bir oktav aşağı, 2× bir oktav yukarı. Son söz her zaman alt ve üst sınırda.","½× drops an octave and 2× raises one. Frequency limits apply last.")],
['oscLow',ui("Alt sınır","Lower bound"),1,520,100,' Hz',''],
['oscHigh',ui("Üst sınır","Upper bound"),1,520,220,' Hz',''],
['pull',ui("Merkeze çek","Centre pull"),0,100,17,'%',ui("Takipte her kelime veya basamağın ortanca tonuna, sabit modda tek bir tona yaklaştırır.","Pull towards the median of each word or step, or a single fixed frequency.")],
['root',ui("Sabit merkez","Fixed centre"),75,320,165,' Hz',ui("Makine bu frekansa yaklaşır. Merkeze çek sıfırsa etkisizdir.","The machine approaches this frequency when centre pull is above zero.")],
['oscEarly',ui("Takip zamanı","Tracking offset"),-250,250,0,' ms',''],
['oscLate',ui("En geç","Latest"),-250,250,0,' ms',''],
['oscMin',ui("Ek basamak","Extra step"),-12,12,0,' st',''],
['oscMax',ui("Üst basamak","Highest step"),-12,12,0,' st',''],
['oscChance',ui("Değişme şansı","Change probability"),0,100,100,'%',ui("Her yerel tonda takip zamanı ve ek basamak için ayrı bir seçim yapılır. %0’da ikisi de kapanır.","Each local note gets a draw for timing and pitch offsets. Zero disables both.")],
['oscSeed',ui("Takip deseni","Tracking pattern"),0,2147483647,0,'',''],
['oscHold',ui("Notayı tut","Hold note"),0,300,0,' ms',ui("Örneğin 100 ms boyunca tek notada kalır, sonra yeni tonu alır. Kelimeler akmaya devam eder. 0 ms’de sürekli izler.","Hold a note for a fixed interval before updating. Zero tracks continuously."),25],
['noise',ui("Gürültü karıştır","Noise mix"),0,100,0,'%',ui("Artırınca titreşime daha çok kumlu, hışırtılı ses karışır.","Blend grainy noise into the vibration.")],
['jitter',ui("Rastgele titreşim","Pitch jitter"),0,100,0,'%',ui("Artırınca perde kısa ve rastgele sapmalar yapar. Sıfırda bu sapmalar kapanır.","Introduce brief random changes in pitch. Zero disables jitter.")],
['tailRatio',ui("Ünlü kuyruğu","Vowel tail"),0,100,0,'%',ui("Uzayan son ünlüden sonra tıslama saptanırsa osilatör devam eder. Oran, ölçülen ünlü çekirdeğine göredir. 0 mevcut korumayı kullanır.","On a detected hiss after a stretched open vowel, sustain the carrier for a share of the measured vowel core. 0 keeps the original hiss control.")],
['partials',ui("Üst sesler","Harmonics"),1,52,52,'',ui("Azaltınca titreşimin üst frekansları azalır. Ses daha yalın ve yuvarlak gelebilir.","Lower counts cut upper harmonics, especially on low notes.")],
['tilt',ui("Koyu ↔ parlak","Dark ↔ bright"),-10,10,0,ui(" dB/okt"," dB/oct"),ui("Eksi değer alt frekansları, artı değer üst frekansları öne çıkarır. Orta nokta 1 kHz.","Negative values favour bass and positive values favour treble. Pivot at 1 kHz.")]]],
[ui("Rezonans","Resonance"),ui("Ünlüler ne kadar seçilsin?","How distinct should vowels sound?"),ui("Aynı notayı “a” veya “i” gibi duymamızı sağlayan ses dağılımını değiştirir. Önce makine payını artır.","The spectral envelope gives vowels their shape at the same pitch. Raise the machine mix first."),[
[ui("Zarfsız","No envelope"),{env:0,bypass:0}],[ui("Yarı zarf","Half envelope"),{env:50,bypass:0}],[ui("Zarfı geri ver","Restore envelope"),{env:100,bypass:0}],[ui("Hibrit","Hybrid"),{env:100,bypass:100}]],[
['env',ui("Ünlülerin şekli","Vowel shape"),0,100,100,'%',ui("Azaltınca makine kanalında farklı ünlüleri birbirinden ayırmak zorlaşır. Sıfırda bile sesin ritmi kalır.","Reducing the envelope makes vowels harder to distinguish. Rhythm stays intact.")],
['bypass',ui("Modelden ayrıntı al","Model detail"),0,100,100,'%',ui("Artırınca modelin özellikle tizlerdeki ayrıntıları geri gelir. Bu değer doğrudan karışım yüzdesi değildir.","Restore original model detail, particularly at high frequencies.")]]],
[ui("Takılma","Stutter"),ui("Nerede ve kaç kez takılsın?","Where and how often should it repeat?"),ui("Hangi seslerin aday olacağını aşağıda belirleyebilirsin. Kısa bir kesit tekrarlanır, sonra okuma devam eder.","Choose eligible sound transitions below. The voice repeats a slice and resumes speaking."),[
[ui("Ünlüde teyp","Vowel tape"),{p0:40,p1:65,p75:15,p83:15,p4:1.7,p84:100,p85:1,p36:0,p2:65,p49:36,p3:7,p50:0,p47:12,p9:88,p51:72}],[ui("Hece tekrarı","Syllable repeat"),{p0:14,p1:4}],[ui("Sık","Frequent"),{p0:55,p1:75,p4:1.3,p2:70,p49:42,p3:14,p50:0}],[ui("Teyp","Tape"),{p0:40,p1:65,p75:15,p83:15,p4:1.7,p84:100,p36:0,p2:65,p49:36,p3:7,p50:0,p47:12,p9:88,p51:72}],[ui("Bitişler","Endings"),{p83:58,p4:1.4,p84:100,p36:0,p49:38,p2:62,p50:0,p3:6}]],[
['p91',ui("Nadir kelimeleri öne çıkar","Favour rare words"),0,100,0,'%',ui("İngilizce sıklığına göre aday şansını değiştirir. Listede olmayan sözcükler nadir sayılır. Yakın adaylar çakışınca daha nadir olan öne geçebilir. %0 ve %100 çekilişleri sabit kalır.","English word frequency shifts the odds. Unlisted words count as rare. Rare words can win close conflicts. Draws at 0% and 100% stay fixed.")],
['p87',ui("En az tur","Minimum loops"),1,6,2,'×',ui("Her olay için iki uç arasında tam sayı seçilir.","Each event draws an integer between the two limits.")],
['p88',ui("Ünlü seçimi","Vowel selection"),[ui("Tüm uygun ünlüler","All eligible vowels"),ui("Belirgin olanlar","Prominent"),ui("Yalnız en güçlüler","Strongest only")],0,ui("Belirgin modda ünlünün ortası kelimenin en güçlü anından en çok 6 dB aşağıda olabilir. En güçlüler için sınır 3 dB.","Prominent allows vowels within 6 dB of the word peak. Strongest allows 3 dB.")],
['p90',ui("Kapalı ünlüler","Muted vowels"),0,2147483647,0,'',ui("Kapattığın ünlü için seçilen teyp atlanır.","Skip a tape event when its selected vowel is muted.")],
['p89',ui("Teyp kaynağı","Tape source"),[ui("Ses kesiti","Sound slice"),ui("Duyulan çıkış","Output capture")],0,ui("Duyulan çıkış, yalnızca kısa kesiti yankısı ve diğer efektleriyle yakalar. Hece tekrarında daima ses kesiti kullanılır.","Capture the slice with its current echo and effects. Syllable repeats always use the source slice.")],
['p41',ui("Efektler","Effects"),[ui("Her turda işle","Process each loop"),ui("Tekrarı kuru çal","Play dry")],1,ui("Kuru turda seçilen ses doğrudan çalar. Önceden başlayan yankı sönebilir. İşle seçeneği her turu efektlerden yeniden geçirir.","A dry loop plays the chosen source directly. Existing echoes can decay.")],
['p56',ui("Kuru tekrar sesi","Dry repeat source"),[ui("Karakter karışımı","Character mix"),ui("Makine kanalı","Machine channel"),ui("Model kanalı","Model channel")],0,ui("Yalnızca tekrarın tınısını değiştirir. Konuşma kendi karışımıyla devam eder.","Change the repeated slice alone. Speech continues with its original mix.")],
['p0',ui("L M N R W Y → ünlü","L M N R W Y → vowel"),0,100,0,'%',ui("L, m, n, r, w veya y sesiyle başlayan sözcüklere şans verir. Örneğin like kelimesindeki ilk iki ses.","The initial sounds /l m n ɹ w j/ must lead into a vowel.")],
['p1',ui("Ünlü başlangıcı","Initial vowel"),0,100,0,'%',ui("İlk duyulan ses bir ünlüyse sözcük aday olur. Yazılışa değil telaffuza bakar. Çok kısa başlangıçlar elenir.","The first pronounced sound must be a long enough vowel.")],
['p74',ui("Diğer ünsüz → ünlü","Other C → vowel"),0,100,0,'%',ui("Başta k, t, p veya s gibi bir ünsüzden hemen sonra ünlü gelirse bu çifte şans verir. Örneğin cat içindeki ka.","An initial consonant such as /k t p s/ goes directly into a vowel.")],
['p75',ui("İçte ünsüz → ünlü","Inner C → vowel"),0,100,0,'%',ui("Sözcüğün içinde bir ünsüzden ünlüye geçerken şans verir. Örneğin banana içindeki na. Uzun sözcüklerin birden fazla şansı olabilir.","Each internal consonant-to-vowel transition has a chance. A word may contain several.")],
['p76',ui("Ünlü → ünsüz","Vowel → consonant"),0,100,0,'%',ui("Bir ünlünün ardından ünsüz geldiğinde o geçişe şans verir. Örneğin inside içindeki in.","The sound after a vowel must be a consonant.")],
['p83',ui("Son iki ses","Last two sounds"),0,100,0,'%',ui("Sözcüğün son iki sesinden en az biri ünlüyse o çifte şans verir. Örneğin caught sonundaki ot.","One of the two final sounds must be a vowel.")],
['p4',ui("En az ara","Minimum gap"),0,15,4,ui(" sn"," s"),ui("Otomatik tekrarlar arasındaki en kısa süre. Elle seçilen heceler önceliklidir.","Space out automatic repeats. Explicit syllables take priority and can be adjacent."),.1],
['p86',ui("Takılma","Stutter"),[ui("Açık","On"),ui("Kapalı","Off")],0,ui("Kapalıyken tekrar duymazsın. Diğer tercihler saklanır.","Mute repeats while keeping the settings.")],
['p85',ui("Teyp nerede dönsün?","Loop position"),[ui("Ses çifti","Sound pair"),ui("Ünlünün içi","Inside vowel")],0,ui("Ses çiftinde seçilen geçişi döndürür. Ünlüde aynı kelimenin en belirgin ünlüsünün içine gider. Uygun ünlü yoksa kelime atlanır.","Repeat the selected transition or move to a strong vowel in the same word.")],
['p84',ui("Teyp olasılığı","Tape probability"),0,100,0,'%',ui("%0 kesiti önce dener, sonra seçilen ses çiftinin başına döner. %100 doğrudan kesitin olduğu yerde takılır. Arada iki tür karışır.","0% plays a fragment before the source. 100% loops in place and resumes.")],
['p36',ui("Süre nasıl kullanılsın?","Time allocation"),[ui("Her tekrar için","Per repeat"),ui("Turlara böl","Split across loops")],1,ui("Her turda 60 ms seçersen 3 tur 180 ms ses eder. Toplam 60 ms seçersen aynı zamanı üç tur ve aralar paylaşır.","Three 60 ms loops use 180 ms. A shared 60 ms budget includes all three loops and gaps.")],
['p49',ui("En kısa kesit","Shortest slice"),20,200,115,' ms',ui("Bu olay için kaç milisaniyelik ses kopyalanacağını alt ve üst uçlar belirler. Kısa kesitler daha hızlı titreşir.","Lower bound for the length of the repeated sound.")],
['p2',ui("En uzun kesit","Longest slice"),20,200,115,' ms',ui("Seçilen ses daha kısaysa onun süresini aşmaz. İki uç eşitse süre sabitlenir.","A shorter sound limits the slice automatically.")],
['p50',ui("En kısa boşluk","Shortest gap"),0,130,19,' ms',ui("Her küçük tekrardan sonraki sessizlik. Sıfıra yaklaşınca turlar birbirine bağlanır.","Silence after each loop. Zero joins loops directly.")],
['p3',ui("En uzun boşluk","Longest gap"),0,130,27,' ms',ui("Artırınca turlar birbirinden daha belirgin ayrılabilir. Her takılma için bir ara seçilir.","Raise to space out loops.")],
['p35',ui("En çok tur","Maximum loops"),1,6,2,'×',ui("3 turda kesiti üç kez fazladan duyarsın. Asıl okumaya sonra devam edilir.","Three loops add three copies of the slice.")],
['p51',ui("En düşük ses","Minimum level"),0,100,77,'%',ui("İlk tekrarın en düşük seviyesi. %50 yaklaşık yarı genlik verir.","Lowest first-loop amplitude. 50% means half amplitude.")],
['p9',ui("En yüksek ses","Maximum level"),0,100,77,'%',ui("İlk tekrarın en yüksek seviyesi. %100 ana kesitle aynı genliği kullanır.","Highest first-loop amplitude. 100% matches the source slice.")],
['p47',ui("Her turda kıs","Decay per loop"),0,80,22,'%',ui("%20 seçersen her tur bir öncekinden %20 daha kısık çalar. Sıfırda bütün turlar eşittir.","At 20% each loop keeps 80% of the previous level.")]]],
[ui("Çıkış","Output"),ui("Son ses nasıl duyulsun?","How should the result sound?"),ui("Karşılaştır ile iki sürümü dinle. Bu efektler çalarken değişir.","Use Compare to switch between versions as you adjust the effects."),[
[ui("Kuru","Dry"),{p18:0,p19:0}],[ui("Uzak","Distant"),{p18:22,p19:15,p20:280}]],[
['p12',ui("Parlaklık","Brightness"),-40,60,0,'%',ui("Artırınca tizler daha belirgin gelir. Eksi değer sesi koyulaştırır.","Raise to bring out the high frequencies.")],
['p13',ui("Doygunluk","Saturation"),0,80,0,'%',ui("Artırınca kuvvetli tepeler daha çok sıkışır. Fazlası pürüzlü duyulabilir.","Round off louder peaks more strongly.")],
['p15',ui("Koro","Chorus"),0,65,0,'%',ui("Artırınca hafif geciken ve dalgalanan kopya daha çok duyulur. Ses kalınlaşabilir.","Blend a slightly delayed and modulated copy.")],
['p16',ui("Metalik titreşim","Metallic modulation"),0,65,0,'%',ui("Artırınca ses düzenli kesilip açılır. Metalik bir titreşim eklenir.","Apply periodic amplitude changes for a metallic edge.")],
['p18',ui("Oda yankısı","Room reverb"),0,65,0,'%',ui("Artırınca ses bittikten sonra odada kalan kuyruk belirginleşir.","Increase the reflected sound that remains after the voice.")],
['p19',ui("Eko seviyesi","Echo level"),0,65,0,'%',ui("Artırınca gecikmeli kopyayı daha yüksek duyarsın. Sıfırda kopya kapanır.","Raise the level of the delayed copy.")],
['p20',ui("Eko gecikmesi","Echo delay"),40,640,178,' ms',ui("Artırınca sesin kopyası daha geç gelir. Çok kısa sürelerde tek bir kalın ses gibi duyulabilir.","Increase to move the echo later. Very short delays thicken the sound.")]]]]

const groups=buildGroups()
const base={seed:32,mode:0,where:28,trShift:0,trRhythm:0,trDecoder:0},baseMix=defaults.slice()
Object.assign(baseMix,{0:0,1:0,6:0,7:0,10:0,11:0,12:0,13:0,14:0,15:0,16:0,18:0,19:0,21:100,22:0,23:0,25:0,34:0})
for(let i=10;i<=22;i++)baseMix[i+47]=baseMix[i]
for(let g of groups)if(g)for(let [k,name,min,max,d] of g[4])if(!codec.test(k))base[k]=Array.isArray(min)?max:d
baseMix[87]=baseMix[35]
const keyset=i=>i===4?['weights','trShift','trRhythm','trDecoder']:groups[i][4].map(x=>x[0])

const order=[4,3,0,1,5,6,7,8]
const validLayer=i=>i===2||order.includes(i)
// Bypass in old saves must be resolved before the retired layer disappears.
// Never wake up dormant values such as a 90% rate or +100 ms comma.
const legacyTiming=['comma','phrase','listGap','paragraph','asideGap','lengthen','asideTone']
function migrate(design,off=[]){
 const d={...design}
 if(new Set(off).has(2)){
  for(const k of [...legacyTiming,'ending','reset'])delete d[k]
  d.rate=100
 }
 if(d.asideTone&&!d.asidePitch&&!d.asidePitchMax)d.asidePitch=d.asidePitchMax=d.asideTone
 delete d.asideTone
 for(const k of articulationRanges)d[k+'Max']??=d[k]??0
 for(const k of timingRanges){
  d[k]??=100
  d[k+'Max']??=d[k]
 }
 return d
}
const solo=id=>voices.map((_,i)=>i===id?10000:0)
// Convert the two old lerps into exact hundredths of a percent.
function weightsOf(v,voice){
 if(Array.isArray(v.weights)&&v.weights.length===voices.length&&v.weights.some(x=>x>0))return v.weights.slice()
 let a=solo(Math.max(0,voices.indexOf(voice)))
 for(let [i,p] of [[v.other,v.blend],[v.third,v.color]])if(p&&voices[i]){
  a=a.map(x=>Math.round(x*(1-p/100)));a[i]+=p*100
 }
 return a
}
function effective(design,values,off){
 let d={questionScope:base.questionScope,...migrate(design,off),trimTail:0},p=values.slice()
 delete d.wordStutters // Applied after synthesis, so keep the neural cache reusable.
 for(let i of off){
  if(!order.includes(i))continue
  for(let k of keyset(i)){
   if(codec.test(k))p[+k.slice(1)]=baseMix[+k.slice(1)]
   else if(k!=='where')d[k]=base[k]
  }
  if(i===3){delete d.phoneClock;delete d.wordTime;for(const k of legacyTiming)delete d[k]}
  if(i===0){d.questionScope=0;delete d.pitchEnd}
  if(i===8){delete d.acoustics;delete d.levelEnd}
  if(i===4){delete d.identityEnd;delete d.rhythmPrint;delete d.rhythmAmount;delete d.voicePrint;delete d.identity;delete d.weights;d.blend=0;d.color=0}
  if(i===7){p[86]=1;d.mode=0}
 }
 if(!p[11])d.tailRatio=0
 return {design:d,values:p}
}
return {stutterWord,validWordStutters,voices,groups,buildGroups,articulationRanges,timingRanges,legacyTiming,validLayer,migrate,base,baseMix,keyset,order,solo,weightsOf,effective}
})()

// Plan whole utterances before synthesis. A line wrap is not a voice reset.
// Score the whole suffix so a good local cut cannot strand a tiny last line.
function planReading(text){
 if(!/[\p{L}\p{N}]/u.test(text))return []
 const words=[],breaks=[],costs=[]
 let last=0,quoted=false,prefix=''
 for(const m of text.matchAll(/\S+/gu)){
  const w=m[0],gap=text.slice(last,m.index),prev=words.at(-1)||''
  const paragraph=/\n\s*\n/.test(gap)
  const abbreviation=/^(?:(?:[a-z]\.)+|(?:dr|mrs?|ms|prof|vs|etc|st|jr|sr|sn|örn)\.)$/iu.test(prev)
  const stop=/[.!?…]["'”’)\]]*$/u.test(prev)&&!abbreviation
  const clause=/[;:,—]["'”’)\]]*$/u.test(prev)
  const penalty=quoted||abbreviation?25:paragraph?0:stop?0.4:clause?2.5:6
  if((w.match(/["“”\x60]/g)||[]).length%2)quoted=!quoted
  last=m.index+w.length
  if(!/[\p{L}\p{N}]/u.test(w)){
   if(words.length)words[words.length-1]+=' '+w
   else prefix+=w+' '
   continue
  }
  breaks.push({paragraph,penalty})
  words.push(prefix+w)
  prefix=''
  // Numbers expand considerably in both front ends.
  costs.push(w.length+6*(w.match(/\d/g)||[]).length)
 }
 const n=words.length,next=[],score=[],short=[]
 score[n]=short[n]=0
 for(let i=n-1;i>=0;i--){
  let size=-1
  score[i]=short[i]=Infinity
  for(let j=i;j<n;j++){
   size+=costs[j]+1
   if(size>280&&j>i)break
   const split=j+1===n?0:breaks[j+1].penalty
   // Only allow a short passage when there is no complete packing without one.
   const count=short[j+1]+Number(size<100)
   const cost=score[j+1]+split+((size-180)/75)**2
   if(count<short[i]||(count===short[i]&&cost<score[i])){
    short[i]=count;score[i]=cost;next[i]=j+1
   }
  }
 }
 const parts=[]
 for(let i=0;next[i];i=next[i]){
  parts.push({text:words.slice(i,next[i]).join(' '),p:i>0&&breaks[i].paragraph,anchor:parts.length*1024})
 }
 return parts
}

// Source rows may be old pre-split fragments. Keep chapter boundaries.
function planBook(rows){
 const book=[]
 for(let i=0;i<rows.length;){
  const {section}=rows[i]
  let text=rows[i++].text
  while(i<rows.length&&rows[i].section===section){
   text+=(rows[i].p?'\n\n':' ')+rows[i++].text
  }
  for(const p of planReading(text))book.push({...p,section,anchor:book.length*1024})
 }
 return book
}

if(typeof module!=='undefined')module.exports={planReading,planBook,MeltLayers,makePlan,pairs,repeatChance}

// Speech language belongs to the saved character, independently of UI locale.
const MeltSpeech=(()=>{
 const trVoices=[...MeltLayers.voices,'Nisan']
 const examples=[
  'Merhaba, ben Serona. Sesimi duyabiliyor musun?',
  'Işıkları kapattım. Şimdi konuşmaya başlayabiliriz.',
  'Üç çocuk, öğleden sonra üzüm ve çilek yiyecek.',
  'Her sinyal gelecekten gelen bir mesajdır.',
  'İstanbul’da yağmur yavaşladı. Küçük bir ışık, şehrin öbür ucunda yanıp sönüyor.',
  'Saat 09:30’da görüşürüz. Sinyal gücü yüzde yirmi beş.'
 ].join('\n')
 let book,library,scripts
 async function init(){
  if(library)return
  const r=await fetch('/library.json',{cache:'no-store'})
  if(!r.ok)throw Error('Could not load scripts')
  library=await r.json()
  scripts={en:library.en,tr:library.tr}
  library.en=planBook(scripts.en)
  book=library.tr=planBook(scripts.tr)
 }
 const original=(tr=true)=>scripts[tr?'tr':'en'].map(x=>x.text).join('\n')
 function passages(text=localStorage.meltReadingTR28){
  if(text==null||text===original())return book
  return planReading(text)
 }
 const mode=s=>s?.engine==='glados'?'glados':s?.language==='tr'?(s.engine==='kokoro'?'tr-kokoro':'tr'):'en'
 const fields=key=>({language:key.startsWith('tr')?'tr':'en',engine:key==='glados'?'glados':key==='tr'?'kikiri':'kokoro'})
 const voicesFor=key=>key.startsWith('tr')?trVoices:MeltLayers.voices
 function weights(v,voice,key){
  const names=voicesFor(key),orig=v.weights?.length===trVoices.length?v.weights:MeltLayers.weightsOf(v,voice)
  let vals=names.map((_,i)=>orig[i]||0)
  if(voice==='Nisan'&&key.startsWith('tr')&&!v.weights)vals=names.map(n=>n==='Nisan'?10000:0)
  let total=vals.reduce((a,b)=>a+b,0)
  if(!total)return names.map((_,i)=>i===Math.max(0,names.indexOf(voice))?10000:0)
  if(total===10000)return vals
  vals=vals.map(x=>Math.round(x*10000/total))
  vals[vals.indexOf(Math.max(...vals))]+=10000-vals.reduce((a,b)=>a+b,0)
  return vals
 }
 return {mode,fields,voicesFor,weights,examples,passages,init,original,get library(){return library}}
})()

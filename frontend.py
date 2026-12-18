"""Deterministic English chat -> spoken text -> Kokoro phonemes."""
import zyphra_textnorm as zy
import re,unicodedata,datetime,time
from functools import lru_cache
from markdown_it import MarkdownIt
from num2words import num2words
md=MarkdownIt('commonmark',{'html':False})
marks=',:;.!?'
@lru_cache(2048)
def num(s,mode='cardinal'):
 if mode=='digits' or (len(s)>1 and s.startswith('0')):return ' '.join(num(c) for c in s)
 return num2words(int(s),to=mode).replace(',','').replace(' and ',' ')
def plain(s,notes):
 lines=[]
 for t in md.parse(s):
  if t.type in ('code_block','fence'):
   notes.append('code block omitted');continue
  if t.type!='inline':continue
  line=''.join(c.content if c.type in ('text','code_inline','image') else ' ' if c.type in ('hardbreak','softbreak') else '' for c in t.children).strip()
  if line:lines.append(line)
 return ' '.join(line+('.' if i+1<len(lines) and line[-1] not in '.,:;?!' else '') for i,line in enumerate(lines))
units={'ms':'millisecond','kg':'kilogram','km':'kilometer','mm':'millimeter','cm':'centimeter','gb':'gigabyte','mb':'megabyte','hz':'hertz','khz':'kilohertz','mhz':'megahertz','ghz':'gigahertz','fps':'frames per second','%':'percent'}
token=re.compile(r"""(?<![\w.])(?:
 (?P<date>\d{4}-\d\d-\d\d) |
 (?P<clock>(?:[01]?\d|2[0-3]):[0-5]\d(?:\s?[ap]\.?m\.?)?) |
 (?P<version>v?\d+(?:\.\d+){2,}|v\d+\.\d+) |
 (?P<money>[$£€](?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?) |
 (?P<ord>\d+(?:st|nd|rd|th)) |
 (?P<amount>[-−+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s?(?:kHz|MHz|GHz|Hz|fps|ms|kg|km|mm|cm|GB|MB|%))?)
 )(?!\w)""",re.X|re.I)
def normalize(text,quote='literal',numbers='auto',colon='auto',lex=None,stop=0):
 notes=[]
 s=plain(unicodedata.normalize('NFC',text),notes).translate(str.maketrans('“”‘’','""'+"''"))
 # Delegate only unambiguous fractions and web addresses to the English grammar.
 def special(m):
  piece=m[0].rstrip('.,;!?')
  unit=re.search(r'(kg|km|mm|cm|ms|Hz)$',piece) if piece[0].isdigit() else None
  if unit:
   q=piece[:unit.start()].strip()
   return zy.normalize(q,'en')+' '+units[unit[0].lower()]
  return zy.normalize(piece,'en')+m[0][len(piece):]
 s=re.sub(r'https?://[^\s"<>]+|(?<![\d/])\d{1,4}/[1-9]\d{0,3}(?![\d/])(?:\s?(?:kg|km|mm|cm|ms|Hz)\b)?',special,s)
 for a,b in (lex or {}).items():
  if a.strip() and b.strip():s=re.sub(r'(?<!\w)'+re.escape(a.strip())+r'(?!\w)',lambda m:b.strip(),s,flags=re.I)
  if len(s)>2500:raise ValueError('Sözlük genişlemesi çok uzun')
 # Protect decimal separators, clocks, versions and thousands groups before remapping punctuation.
 series=[m.span() for m in re.finditer(r'\b(?:[12]\d{3},\s+){2,}[12]\d{3}\b',s)]
 def read(m):
  v=m[0];k=m.lastgroup;left=s[max(0,m.start()-36):m.start()].lower()
  if len(v)>32:return v
  if k=='clock':
   a,b=re.split(':',v);mm=b[:2];suffix=b[2:].lower().strip().replace('.','')
   return num(str(int(a)))+' '+('o’clock' if mm=='00' and not suffix else '' if mm=='00' else 'oh '+num(mm[1]) if mm[0]=='0' else num(mm))+(' '+suffix.upper() if suffix else '')
  if k=='date':
   try:d=datetime.date.fromisoformat(v)
   except ValueError:notes.append('invalid date '+v);return v
   return d.strftime('%B ')+num(str(d.day),'ordinal')+' '+num(str(d.year),'year')
  if k=='ord':return num(v[:-2],'ordinal')
  if k=='version' or ('.' in v and re.search(r'version\s*$',left)):
   return ('version ' if v[0].lower()=='v' else '')+' dot '.join(num(c) for c in v.lstrip('vV').split('.'))
  if k=='money':
   a,_,b=v[1:].replace(',','').partition('.');b=str(int(b.ljust(2,'0')))
   unit,small={'$':('dollar','cent'),'£':('pound','penny'),'€':('euro','cent')}[v[0]]
   result=num(a)+' '+unit+('s' if int(a)!=1 else '')
   if b!='0':result+=' and '+num(b)+' '+(small if b=='1' else 'pence' if small=='penny' else small+'s')
   return result
  sign='minus ' if v[0] in '-−' else 'plus ' if v[0]=='+' else ''
  digits,u=re.fullmatch(r'([-−+]?[0-9,.]+)\s*(.*)',v).groups();digits=digits.lstrip('+-−')
  a,_,b=digits.replace(',','').partition('.')
  mode='cardinal'
  if numbers=='digits' or re.search(r'\b(?:pin|code|id|otp)\s*[:#]?\s*$',left):mode='digits'
  elif len(a)==4 and not (u or b or sign or ',' in digits) and 1000<=int(a)<=2999:
   if numbers=='year' or (numbers=='auto' and (any(l<=m.start()<r for l,r in series) or re.search(r'\b(?:in|since|until|year|during|by|from|of|before|after)\s+$',left))):mode='year'
  result=sign+num(a,mode)+(' point '+num(b,'digits') if b else '')
  if u:
   unit=units[u.lower()]
   result+=' '+unit+('s' if (a!='1' or b) and not unit.endswith(('hertz','second','percent')) else '')
   if unit=='millisecond' and (a!='1' or b):result+='s'
  return result
 s=token.sub(read,s)
 if len(s)>3500:raise ValueError('Kısa bir bölüm seç')
 def quoted(m):
  content=m[1].strip()
  if quote=='literal':return ' quote, '+content.rstrip('.,')+', unquote'+('.' if content.endswith('.') else '')+' '
  if quote=='plain':return content
  return ', '+content+(' ' if content.endswith(tuple('.!?')) else ', ')
 s=re.sub(r'"([^"\n]+)"',quoted,s)
 s=re.sub(r"(?<!\w)'([^'\n]+)'(?!\w)",quoted,s)
 s=re.sub(r'\s+([,.;:?!])',r'\1',s);s=re.sub(r'^,\s*|,(?=[,.;:?!])','',s)
 s=re.sub(r'([.!?]),',r'\1',s)
 # Only ordinary prose punctuation remains after clocks and URLs are normalized.
 s=re.sub(r'(?<=\D):(?=\D|$)|(?<=\d):(?=\s|$)',lambda m:'. ' if re.match(r'\s*(?:[A-Z]|quote\b)',s[m.end():]) else ', ',s)
 return ' '.join(s.split()),notes
@lru_cache(1)
def pipe():
 from kokoro import KPipeline
 p=KPipeline(lang_code='a',model=False,repo_id='hexgrad/Kokoro-82M')
 return p
def phrasing(s,p):
 # Clause boundaries only. Avoid adding pauses inside noun lists.
 if len(s.split())<14:return s
 nlp=p.g2p.nlp
 if 'parser' not in nlp.pipe_names:nlp.enable_pipe('parser')
 doc=nlp(s);changes=[]
 for sent in doc.sents:
  if len(sent)<14:continue
  for t in sent:
   if t.lower_ not in ('and','but','yet','so') or t.i-sent.start<6 or sent.end-t.i<5:continue
   if doc[t.i-1].is_punct or t.dep_!='cc':continue
   left=[a for a in doc[max(sent.start,t.i-12):t.i] if a.tag_.startswith('VB')]
   right=doc[t.i+1:min(sent.end,t.i+10)]
   if left and any(a.dep_ in ('nsubj','nsubjpass') and a.head.i>t.i and a.head.tag_.startswith('VB') for a in right):
    changes.append(t.idx)
 for i in reversed(changes):s=s[:i].rstrip()+', '+s[i:]
 return s
def compile_text(text,**kw):
 lex=kw.pop('lex',{}) or {}
 # Land's coinage. A personal spelling or phoneme entry takes precedence.
 if not any(k.strip().casefold()=='intelligenic' for k in lex):
  lex={**lex,'intelligenic':'/ɪntˌɛlɪʤˈɛnɪk/'}
 overrides={k.strip().casefold():v[1:-1] for k,v in lex.items() if len(v)>=2 and v.startswith('/') and v.endswith('/')}
 for key,value in overrides.items():
  if not value or not key or any(c.isspace() or c in marks for c in value) or ' ' in key:raise ValueError('Fonem kaydı tek kelime ve boşluksuz okunuş ister')
 t=time.perf_counter();s,notes=normalize(text,lex={k:v for k,v in lex.items() if k.strip().casefold() not in overrides},**kw);mid=time.perf_counter()
 if not s:raise ValueError('Boş metin')
 p=pipe();s=phrasing(s,p);ph,ts=p.g2p(s)
 words=[]
 for tk in ts:
  q=overrides.get(tk.text.casefold(),tk.phonemes)
  if tk.text.casefold() in overrides:notes.append(tk.text+' /'+q+'/')
  if not q:
   if any(ch.isalnum() for ch in tk.text):raise ValueError('Okunamayan sözcük · '+tk.text)
   continue
  if q in marks and words:words[-1].append([tk.text,q])
  elif q not in ('“','”','"'):words.append([[tk.text,q]])
 return s,words,notes,round((mid-t)*1000,3),round((time.perf_counter()-mid)*1000,3)

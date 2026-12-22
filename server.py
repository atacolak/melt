from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import re,hashlib,tempfile,secrets,unicodedata
import wave,io,subprocess,json,threading,os,struct,select,time
from pathlib import Path
import shlex,sys
from urllib.parse import urlsplit,parse_qs
guard=threading.Lock()
ROOT=Path(__file__).resolve().parent
DATA=Path(os.environ.get('MELT_DATA_DIR',Path.home()/'.local/share/melt'))
PORT=int(os.environ.get('MELT_PORT',8765))
HOSTS=(f'127.0.0.1:{PORT}',f'localhost:{PORT}')
COMMAND=shlex.split(os.environ.get('MELT_WORKER','')) or [sys.executable,str(ROOT/'worker.py')]

worker=None
def exchange(req):
 global worker
 if worker is None or worker.poll() is not None:
  worker=subprocess.Popen(COMMAND,stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=0)
 deadline=time.monotonic()+150
 def read(n):
  a=bytearray()
  while len(a)<n:
   if not select.select([worker.stdout],[],[],max(0,deadline-time.monotonic()))[0]:raise TimeoutError
   b=worker.stdout.read(n-len(a))
   if not b:raise EOFError
   a.extend(b)
  return bytes(a)
 pending=memoryview(json.dumps(req,ensure_ascii=False).encode()+b'\n')
 while pending:
  n=worker.stdin.write(pending)
  if not n:raise EOFError
  pending=pending[n:]
 code,n=struct.unpack('!II',read(8))
 if n>16000000:raise ValueError
 return code,read(n)
def submit(req):
 global worker
 if not guard.acquire(timeout=40):return 409,b'Synthesis busy'
 try:
  for attempt in range(2):
   try:return exchange(req)
   except (EOFError,TimeoutError,OSError,ValueError):
    if worker:worker.kill();worker.wait()
    worker=None
    if attempt:return 502,b'Worker unavailable'
 finally:guard.release()

# Text is never executed. One private spelling book serves the editor and API.
book=Path(os.environ.get('MELT_LEXICON',DATA/'pronunciations.json'))
book_guard=threading.Lock()
# Editable audition prompts for ambiguous names in the reading. Never
# applied automatically, even to exact matches.
examples={'technocapital':['techno capital','techno cap it all'],
          'semiovirus':['semio virus','semi oh virus'],
          'semiavirus':['semi ay virus','semi ah virus'],
          'anti-cyberian':['anti cyber Ian','anti Siberian'],
          'cyberian':['cyber Ian','Siberian']}
def read_book():
 try:return json.loads(book.read_text())
 except FileNotFoundError:return {}
def speech_mode(req):
 lang=req.get('language','en')
 engine=req.get('engine','kikiri' if lang=='tr' else 'kokoro')
 if lang not in ('en','tr') or engine not in (('kokoro','glados') if lang=='en' else ('kokoro','kikiri','kikiri-nisan')):
  raise ValueError('Use en with kokoro or glados, or tr with kokoro, kikiri or kikiri-nisan.')
 return dict(language=lang,engine=engine)
def hyphens(text):
 # Treat the Unicode hyphen and non-breaking hyphen like their keyboard
 # equivalent inside words. Dashes between clauses remain punctuation.
 return re.sub(r'(?<=[^\W\d_])[‐‑](?=[^\W\d_])','-',text)
def fold(text,tr):
 text=hyphens(text)
 return (text.translate(str.maketrans('Iİ','ıi')) if tr else text).casefold().replace('’',"'")
def state(entries,tr=False):
 revision=hashlib.sha256(json.dumps(entries,sort_keys=True).encode()).hexdigest()[:20]
 rows={k.removeprefix('tr:'):v for k,v in entries.items() if k.startswith('tr:')==tr}
 return dict(revision=revision,entries=rows,examples={} if tr else examples)
def effective(req,entries):
 tr=speech_mode(req)['language']=='tr'
 local=req.get('lex',{})
 if not isinstance(local,dict) or len(local)>24:raise ValueError('Invalid local dictionary')
 if isinstance(req.get('text'),str):req['text']=hyphens(req['text'])
 if not entries:return req
 tokens=set(re.findall(r"[^\W\d_]+(?:['-][^\W\d_]+)*",fold(req.get('text',''),tr)))
 rows=state(entries,tr)['entries']
 # A Turkish spelling is portable across both front ends. Its phonemes
 # may differ, so resolve it with the selected engine on each utterance.
 req['lex']={**{k:(v['spelling'] if tr and v.get('format')!='phonetic' else '/'+v['phones']+'/') for k,v in rows.items() if k in tokens},
             **{fold(k.strip(),tr):v for k,v in local.items()}}
 return req
def parse_phones(text,tr):
 value=unicodedata.normalize('NFC',text.strip())
 if value.startswith('/') and value.endswith('/'):value=value[1:-1]
 if len(value)>78 or not re.fullmatch(r"[a-zAIOQSTWYɑɐɒæɔɖðʤəɚɝɛɜɟɡɥɨɪʝɯɰŋɳɲɴøɸθœɹɾɻʁɽʂʃʈʧʊʋʌɣɤχʎʒʔˈˌːʰʲᵻᵊ͡. ]+",value):
  raise ValueError("Use IPA or Kokoro symbols, e.g. /tˈɛknoʊ/.")
 value=value.replace('͡','').replace(' ','').replace('.','').replace('g','ɡ')
 if not tr:
  for source,target in [('tʃ','ʧ'),('dʒ','ʤ'),('aɪ','I'),('eɪ','A'),('ɔɪ','Y'),('oʊ','O'),('əʊ','Q'),('aʊ','W'),('ɝ','ɜɹ'),('r','ɹ')]:
   value=value.replace(source,target)
 if not value.strip('ˈˌːʰʲ') or value.endswith(('ˈ','ˌ')):raise ValueError('Expected a pronounced sound.')
 return value
def resolve(term,as_text,mode,fmt='spelling'):
 tr=mode['language']=='tr'
 allowed="A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû" if tr else "A-Za-z"
 if fmt not in ('phonetic','spelling'):raise ValueError('Use spelling or phonetic.')
 if fmt=='phonetic':
  phones=parse_phones(as_text,tr)
  code,raw=submit(dict(text=term,preview=True,lex={term:'/'+phones+'/'},**mode))
  if code!=200:raise ValueError(raw.decode())
  if json.loads(raw)['phonemes']!=phones:raise ValueError('Choose one word or hyphenated term.')
  return dict(term=term,spelling=as_text,format=fmt,phones=phones)
 if not isinstance(as_text,str) or not re.fullmatch(f"[{allowed}][{allowed} '-]{{0,78}}",as_text):
  raise ValueError('Okunuşu Türkçe harflerle yaz.' if tr else 'Write the pronunciation in ordinary English words.')
 code,raw=submit(dict(text=as_text,preview=True,**mode))
 if code!=200:raise ValueError(raw.decode())
 phones=json.loads(raw)['phonemes'].replace(' ','')
 if not 1<=len(phones)<=78 or any(c in phones for c in ',.!?:;'):raise ValueError('Try a shorter spelling.')
 code,raw=submit(dict(text=term,preview=True,lex={term:as_text if tr else '/'+phones+'/'},**mode))
 if code!=200 or json.loads(raw)['phonemes']!=phones:raise ValueError('Choose one word or hyphenated term.')
 return dict(term=term,spelling=as_text,phones=phones)
def dictionary(req):
 action=req.get('action','list')
 mode=speech_mode(req);tr=mode['language']=='tr'
 if action=='list':return state(read_book(),tr)
 term=fold(req.get('term','').strip(),tr)
 key=('tr:' if tr else '')+term
 allowed='a-zçğıöşüâîû' if tr else 'a-z'
 if len(term)>50 or not re.fullmatch(f"[{allowed}]+(?:['-][{allowed}]+)*",term):
  raise ValueError('Tek bir kelime seç.' if tr else 'Choose one English word or hyphenated term.')
 if action=='suggest':
  options=None if tr else examples.get(term)
  if not options:
   code,raw=submit(dict(_suggest=term,**mode))
   if code!=200:raise ValueError(raw.decode())
   options=json.loads(raw)
  return dict(term=term,suggestions=options,saved=read_book().get(key))
 if action in ('preview','save'):
  spelling=req.get('spelling','')
  if not isinstance(spelling,str):raise ValueError('Invalid pronunciation')
  row=resolve(term,spelling.strip(),mode,req.get('format','spelling'))
  if action=='preview':return row
 elif action!='remove':raise ValueError('Unknown action.')
 with book_guard:
  entries=read_book()
  if 'revision' in req and req['revision']!=state(entries)['revision']:raise ValueError('Dictionary changed. Reopen and try again.')
  if action=='remove':entries.pop(key,None)
  else:entries[key]=row
  with tempfile.NamedTemporaryFile(mode='w',dir=book.parent,delete=False) as tmp:
   json.dump(entries,tmp,ensure_ascii=False,indent=2)
  os.replace(tmp.name,book)
  return state(entries,tr)

def speech_parts(req):
 # Use the same JS as the studio on the synthesis host, including over SSH.
 code,data=submit({'_planReading':req['text']})
 if code!=200:return code,data
 rows=json.loads(data)
 if not rows:raise ValueError('Missing text')
 if len(rows)>40:raise ValueError('Too many segments.')
 parts=[dict(req,text=row['text'],paragraphEnd=i+1<len(rows) and rows[i+1]['p']) for i,row in enumerate(rows)]
 return 200,parts

def speech_audio(parts):
 chunks=[];stats={}
 for part in parts:
  code,packet=submit(part)
  if code!=200:return code,packet
  header,pcm=packet.split(b'\n',1)
  for key,value in json.loads(header).items():
   stats[key]=stats.get(key,0)+value if isinstance(value,(int,float)) else value
  chunks.append(pcm)
 stats['segments']=len(parts)
 return 200,(stats,b''.join(chunks))

voice_guard=threading.Lock()
DEFAULT_VOICE='serona-flow'

def voice_id(value):
 if not isinstance(value,str) or not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,47}',value.lower()):
  raise ValueError('Voice IDs use 1–48 letters, numbers, hyphens or underscores.')
 return value.lower()

def requested_voice(req):
 key=voice_id(req.get('voice',DEFAULT_VOICE))
 # Old clients use this ID. An explicitly installed snapshot still wins.
 if key=='serona' and not (DATA/'voices/serona.json').is_file():return DEFAULT_VOICE
 return key

def read_voice(name):
 key=voice_id(name)
 for folder in (DATA/'voices',ROOT/'voices'):
  path=folder/(key+'.json')
  if path.is_file():return json.loads(path.read_text())
 raise ValueError('Unknown voice. Run melt-tts --voices to list installed IDs. Publish browser characters from Studio → API.')

def revision(p):
 return hashlib.sha256(json.dumps(p,sort_keys=True).encode()).hexdigest()[:16]

def voice_list():
 ids={p.stem for d in (DATA/'voices',ROOT/'voices') for p in d.glob('*.json') if re.fullmatch('[a-z0-9][a-z0-9_-]{0,47}',p.stem)}
 for key in sorted(ids):
  p=read_voice(key)
  yield dict(id=key,name=p.get('name',key),revision=revision(p),**speech_mode(p))

# Local handoffs are short-lived. Never put pasted text in a URL or a log.
readings={}
reading_guard=threading.Condition()
reading_revision=0

def handoff(key=None,item=None,*,after=None,done=False):
 # One bounded, arrival-ordered inbox. Completed links remain playable until
 # expiry or eviction. Never discard a pending reading to admit a new one.
 global reading_revision
 with reading_guard:
  def changed():
   global reading_revision
   reading_revision+=1
   reading_guard.notify_all()
  def expire():
   now=time.monotonic()
   while readings:
    first=next(iter(readings))
    if readings[first][0]>now:break
    del readings[first]
    changed()
  expire()
  if item is not None:
   if len(readings)>=16:
    oldest=next((k for k,(_,v) in readings.items() if v.get('done')),None)
    if oldest is None:raise ValueError('Reading queue full. Play or remove a reading first.')
    del readings[oldest]
   key=secrets.token_urlsafe(18)
   readings[key]=(time.monotonic()+3600,item)
   changed()
   return dict(id=key)
  if key is not None:
   row=readings.get(key,(None,None))[1]
   if done:
    if row and not row.get('done'):
     row['done']=True
     changed()
    return dict(id=key)
   return row.copy() if row else None
  if after==str(reading_revision):
   reading_guard.wait(timeout=24)
   expire()
  items=[dict(id=k,sender=v.get('sender',''),voice=v['voice'],preview=' '.join(v['text'][:140].split()))
         for k,(_,v) in readings.items() if not v.get('done')]
  return dict(id=next(reversed(readings),None),cursor=str(reading_revision),items=items)

class Handler(SimpleHTTPRequestHandler):
 def handle(self):
  try:super().handle()
  except (BrokenPipeError,ConnectionResetError):
   # A cancelled command or a closed browser tab no longer needs the audio.
   self.close_connection=True
 def __init__(self,*args,**kwargs):
  super().__init__(*args,directory=str(ROOT/'web'),**kwargs)
 def as_json(self,obj):
  b=json.dumps(obj,ensure_ascii=False,allow_nan=False).encode()
  self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8')
  self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control','no-store')
  self.end_headers();self.wfile.write(b)
 def do_GET(self):
  if self.headers.get('Host') not in HOSTS:return self.send_error(403)
  url=urlsplit(self.path)
  if url.path in ('/anatomi','/anatomi/','/anatomi/index.html'):
   self.send_response(302);self.send_header('Location','/'+('?'+url.query if url.query else ''));self.end_headers();return
  if url.path=='/v1/voices':return self.as_json(dict(voices=list(voice_list())))
  if url.path=='/v1/readings':return self.as_json(handoff(after=parse_qs(url.query).get('after',[None])[0]))
  if url.path.startswith('/v1/readings/'):
   entry=handoff(url.path[len('/v1/readings/'):])
   if not entry:return self.invalid('Reading expired. Send the text again.',404)
   return self.as_json(entry)
  if url.path=='/library.json':
   def source(key):
    path=DATA/(key+'.json')
    if not path.is_file():path=ROOT/'examples'/(key+'.json')
    return json.loads(path.read_text()) if path.is_file() else []
   # Open installed voices as editable drafts. Never import script overrides.
   fields=('name','language','engine','voice','values','seed','restricted','phones','muted','synthesis')
   published={};revisions={}
   for item in voice_list():
    key=item['id'];p=read_voice(key)
    published[key]={k:p[k] for k in fields if k in p}
    revisions[key]=revision(p)
   # Templates always come from the bundled designs, even after a local API update.
   templates={p.stem:json.loads(p.read_text())['synthesis'] for p in sorted((ROOT/'voices').glob('*.json'))}
   return self.as_json(dict(en=source('english'),tr=source('turkish'),defaultVoice=DEFAULT_VOICE,
                            personalText=(DATA/'english.json').is_file(),
                            starter=published[DEFAULT_VOICE],published=published,voiceRevisions=revisions,templates=templates))
  return super().do_GET()
 def install_voice(self,req):
  key=voice_id(req.get('id'))
  p=req['profile']
  if not isinstance(p,dict) or not isinstance(p.get('name'),str) or not 0<len(p['name'])<=64:raise ValueError('Name your character first.')
  if req.get('controlsOnly'):
   # A studio save must not replace the agent's pronunciation settings
   # with those of the open script, including a temporary reading.
   old=read_voice(key)
   if req.get('revision')!=revision(old):return self.invalid('Voice changed.',409)
   if speech_mode(old)['language']!=speech_mode(p)['language']:
    raise ValueError('Use Save as for a different language.')
   p={**old,**{k:p[k] for k in ('language','engine','voice','values','seed','restricted','phones','muted','synthesis','style') if k in p}}
  mode=speech_mode(p)
  effective(dict(p,text=''),{})
  code,body=submit(dict(**mode,_profile=p,_validate=True))
  if code!=200:raise ValueError('The character could not be validated.')
  with voice_guard:
   old=next((v for v in voice_list() if v['id']==key),None)
   if (old and old['revision'])!=req.get('revision'):return self.invalid('Voice has changed. Save a copy or reload.',409)
   folder=DATA/'voices';folder.mkdir(parents=True,exist_ok=True)
   with tempfile.NamedTemporaryFile('w',dir=folder,delete=False) as f:
    json.dump(p,f,ensure_ascii=False,allow_nan=False)
   os.replace(f.name,folder/(key+'.json'))
  self.as_json(dict(id=key,revision=revision(p)))

 def do_POST(self):
  speech=self.path=='/v1/audio/speech'
  dictionary_call=self.path=='/v1/pronunciations'
  reading=self.path=='/v1/readings'
  finish=re.fullmatch(r'/v1/readings/([A-Za-z0-9_-]{24})/done',self.path)
  hosts=HOSTS
  origin=self.headers.get('Origin')
  api=speech or dictionary_call or reading
  if (self.headers.get('Host') not in hosts or self.headers.get_content_type()!='application/json'
      or not (api or finish or self.path in ('/take','/v1/voices'))
      or not (origin in tuple('http://'+h for h in hosts) or (api and origin is None))):
   return self.send_error(403)
  mime='application/octet-stream'
  started=time.perf_counter()
  try:
   n=int(self.headers.get('Content-Length','0'))
   # A JSON-escaped supplementary character can take 12 bytes.
   if not 0<n<=(60000*12+256 if reading else 12000):raise ValueError('Request too long')
   req=json.loads(self.rfile.read(n))
   if finish:return self.as_json(handoff(finish[1],done=True))
   if reading:
    value=req.get('input')
    if not isinstance(value,str) or not 0<len(value.encode('utf-16-le'))<=120000 or not any(c.isalnum() for c in value):
     raise ValueError('Send 1–60,000 characters including words or digits.')
    key=requested_voice(req)
    sender=req.get('sender','')
    if not isinstance(sender,str) or len(sender)>48 or not sender.isprintable():
     raise ValueError('Use a sender label of at most 48 printable characters.')
    item=dict(voice=key,profile=read_voice(key),text=value)
    if sender.strip():item['sender']=sender.strip()
    return self.as_json(handoff(item=item))
   if self.path=='/v1/voices':
    return self.install_voice(req)
   if dictionary_call:
    body=json.dumps(dictionary(req)).encode()
    self.send_response(200);self.send_header('Content-Type','application/json')
    self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)))
    self.end_headers();self.wfile.write(body);return
   entries=read_book()
   streaming=False
   if speech:
    if not isinstance(req,dict) or not isinstance(req.get('input'),str) or not req['input'].strip() or len(req['input'])>1200:
     return self.invalid('Expected input text (1–1200 characters).')
    if req.get('model','melt') not in ('melt','kokoro'):raise ValueError('Use model melt.')
    p=read_voice(requested_voice(req))
    mode=speech_mode({**(p if req.get('language',p.get('language','en'))==p.get('language','en') else {}),**req})
    if mode['language']=='en' and p.get('language')=='tr':raise ValueError('Choose an English voice')
    fmt=req.get('response_format','mp3')
    if fmt not in ('wav','pcm','mp3') or req.get('speed',1)!=1 or req.get('instructions'):
     return self.invalid('Use format wav, pcm or mp3. Speed is set by the profile.')
    streaming=req.get('stream',False)
    if type(streaming)!=bool or streaming and fmt!='pcm':return self.invalid('Use response_format pcm for streaming.')
    if 'pronunciation' in req:
     item=dictionary({**req['pronunciation'],**mode,'action':'preview'})
     entries[('tr:' if mode['language']=='tr' else '')+item['term']]=item
    req=dict(**mode,text=req['input'],quote=p.get('quote','literal'),numbers=p.get('numbers','auto'),
             lex=p.get('lex',{}) if p.get('language','en')==mode['language'] else {},_profile=p)
   elif isinstance(req,dict):
    req={k:v for k,v in req.items() if not k.startswith('_')}
   if type(req)==list:
    if len(req)==3:req.extend([0,0,-1,0,0])
    req={'opts':req}
   if not isinstance(req,dict) or not isinstance(req.get('text',''),str) or len(req.get('text',''))>1200:return self.send_error(400)
   effective(req,entries)
   if speech:
    code,parts=speech_parts(req)
    if code!=200:return self.invalid(parts.decode('utf-8','replace'),code)
  except (TypeError,AttributeError,KeyError):return self.send_error(400)
  except ValueError as e:return self.invalid(str(e))
  if streaming:return self.pcm_stream(parts,started)
  if not speech:code,body=submit(req)
  else:
   code,body=speech_audio(parts)
   if code!=200:return self.invalid(body.decode('utf-8','replace'),code)
   stats,body=body
   if fmt=='wav':
    buf=io.BytesIO()
    with wave.open(buf,'wb') as wav:
     wav.setparams((1,2,24000,0,'NONE',''));wav.writeframes(body)
    body=buf.getvalue();mime='audio/wav'
   elif fmt=='mp3':
    try:body=subprocess.run(['ffmpeg','-loglevel','error','-f','s16le','-ar','24000','-ac','1','-i','pipe:0','-f','mp3','-b:a','96k','pipe:1'],input=body,stdout=subprocess.PIPE,check=True,timeout=15).stdout
    except (subprocess.SubprocessError,OSError):return self.invalid('MP3 encoder unavailable',500)
    mime='audio/mpeg'
   stats['total']=round(1000*(time.perf_counter()-started),2)
  self.send_response(code)
  if speech:self.send_header('X-Melt-Timing',json.dumps(stats))
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Type',mime)
  self.send_header('Content-Length',str(len(body)))
  self.end_headers();self.wfile.write(body)
 def pcm_stream(self,parts,started):
  # Write a complete PCM phrase before requesting the next one. No WAV
  # headers in the stream. A failed later phrase must not look like EOF.
  self.close_connection=True
  try:
   for idx,part in enumerate(parts):
    code,packet=submit(part)
    if code!=200:
     if idx==0:return self.invalid(packet.decode('utf-8','replace'),code)
     self.log_error('Segment %d returned %d',idx+1,code);return
    header,pcm=packet.split(b'\n',1)
    if not idx:
     stats=json.loads(header)
     stats.update(total=round((time.perf_counter()-started)*1000,2),segments=len(parts),scope='first')
     self.protocol_version='HTTP/1.1'
     self.send_response(200)
     self.send_header('Content-Type','application/octet-stream')
     self.send_header('Cache-Control','no-store')
     self.send_header('X-Melt-Timing',json.dumps(stats))
     self.send_header('Transfer-Encoding','chunked')
     self.send_header('Connection','close')
     self.end_headers()
    self.wfile.write(('%x\r\n'%len(pcm)).encode()+pcm+b'\r\n')
    self.wfile.flush()
   self.wfile.write(b'0\r\n\r\n')
  except (BrokenPipeError,ConnectionResetError):pass
 def invalid(self,message,code=422):
  body=json.dumps({'error':{'message':message}}).encode()
  self.send_response(code);self.send_header('Content-Type','application/json')
  self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
if __name__=='__main__':
 DATA.mkdir(parents=True,exist_ok=True)
 with ThreadingHTTPServer(('127.0.0.1',PORT),Handler) as server:
  print(f'MELT · http://127.0.0.1:{PORT}',flush=True)
  server.serve_forever()

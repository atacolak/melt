"""Offline contract checks, isolated from any user's actual lexicon."""
import json,tempfile
from pathlib import Path
import server as server
def test():
 assert server.phrases('Signal received. What next?')==['Signal received.','What next?']
 assert server.phrases('Dr. Lee sent 3.14 notes. Go.')==['Dr. Lee sent 3.14 notes.','Go.']
 for text in ('A "two. part" quote.', 'Open https://example.org/path. Please.'):
  assert server.phrases(text)==[text]
 with tempfile.TemporaryDirectory() as d:
  server.book=Path(d)/'entries.json'
  def preview(req):
   return 200,json.dumps(dict(phonemes=req.get('lex',{}).get(req['text'],'/tˈɛst t/').strip('/'))).encode()
  server.submit=preview
  def update(action,**kw):
   return server.dictionary(dict(action=action,term='FoO-Bar',spelling='test t',**kw))
  revision=update('list')['revision']
  assert update('preview')['phones']=='tˈɛstt' and not server.book.exists()
  saved=update('save',revision=revision)
  assert saved==update('list')
  entries=saved['entries']
  assert server.effective(dict(text='FOO-bar.'),entries)['lex']=={'foo-bar':'/tˈɛstt/'}
  assert server.effective(dict(text='FOO-bars.'),entries)['lex']=={}
  assert server.effective(dict(text='foo-bar',lex={'Foo-Bar':'local'}),entries)['lex']=={'foo-bar':'local'}
  try:update('remove',revision=revision)
  except ValueError:pass
  else:raise AssertionError('stale edit not rejected')
  assert not update('remove')['entries']
 print('OK • phrase boundaries, preview, exact match, overrides, conflict, deletion')
if __name__=='__main__':test()

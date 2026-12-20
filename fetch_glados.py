"""Optional GLaDOS assets. Install explicitly, outside the repository."""
from pathlib import Path
import hashlib,os,sys,urllib.request,pickle,json,tempfile,shutil
REV='ea018f57fac8bbdde5057b65e372ddf9ac0758a8'
FILES={
 'glados.onnx':'17ea16dd18e1bac343090b8589042b4052f1e5456d42cad8842a4f110de25095',
 'phomenizer_en.onnx':'b64dbbeca8b350927a0b6ca5c4642e0230173034abd0b5bb72c07680d700c5a0',
 'glados.json':'01f5e602e1ec04daec6d54960e4d641b5de305f39186e40bf9b4a47bd757a489',
 'lang_phoneme_dict.pkl':'bf5591e3a4cbd6e5ea894082c2323e8d36238be68e4d1aab3abd9e7666c74567',
 'idx_to_token.pkl':'398c6fb9016d9ee380684c3b0f2ac6b10f959edc202e9a5fbd6be009bdfcdecb',
 'token_to_idx.pkl':'32b4f54ac2c662b4e6cd9e9dc77461ad08c27c531992ab38359c11375a154e43',
 'LICENSE.txt':'62050a19a4fd287ea5daef68002dbc89025940fe584ad431db821eb0f8d46e15',
 'phonemizer.py':'3027773cec2721fc98b0f81d1deaf53e90d17adf712b1ef8b649533ff0621fd6'}
class PlainData(pickle.Unpickler):
 def find_class(self,*args):raise ValueError('Unexpected class in dictionary')
def root():
 return Path(os.environ.get('MELT_GLADOS_DIR',Path.home()/'.local/share/melt-kokoro/glados-0.1'))
def install(local=None):
 import onnx
 from onnx import helper,TensorProto
 dest=root()
 if (dest/'READY').exists() and (dest/'READY').read_text()==REV:
  print('Installed',dest);return
 dest.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
  tmp=Path(tmp)
  for name,digest in FILES.items():
   path={'LICENSE.txt':'LICENSE.txt','phonemizer.py':'src/glados/TTS/phonemizer.py'}.get(name,'models/TTS/'+name)
   url=('https://github.com/dnhkng/GlaDOS/releases/download/0.1/'+name if name.endswith('.onnx') else f'https://raw.githubusercontent.com/dnhkng/GLaDOS/{REV}/{path}')
   f=tmp/name
   with (open(Path(local)/path,'rb') if local else urllib.request.urlopen(url,timeout=120)) as src, f.open('wb') as out:
    shutil.copyfileobj(src,out)
   if hashlib.sha256(f.read_bytes()).hexdigest()!=digest:raise ValueError('Checksum mismatch '+name)
   if name.endswith('.pkl'):
    with f.open('rb') as data:values=PlainData(data).load()
    f.with_suffix('.json').write_text(json.dumps(values,ensure_ascii=False))
    f.unlink()
  # Expose native VITS token durations without a second acoustic model.
  m=onnx.load(tmp/'glados.onnx')
  clock=next(x.output[0] for x in m.graph.node if x.name=='/Ceil')
  m.graph.output.append(helper.make_tensor_value_info(clock,TensorProto.FLOAT,[1,1,None]))
  onnx.checker.check_model(m)
  onnx.save(m,tmp/'timed.onnx')
  (tmp/'READY').write_text(REV)
  if dest.exists():raise FileExistsError(dest)
  tmp.rename(dest)
 print('Installed',dest)
def install_profile():
 folder=Path(os.environ.get('MELT_DATA_DIR',Path.home()/'.local/share/melt'))/'voices'
 folder.mkdir(parents=True,exist_ok=True)
 data=(Path(__file__).resolve().parent/'examples/glados.json').read_bytes()
 try:
  with (folder/'glados.json').open('xb') as f:f.write(data)
 except FileExistsError:print('Kept existing glados profile in',folder)
 else:print('Added glados profile in',folder)
if __name__=='__main__':
 install(sys.argv[1] if len(sys.argv)>1 else None)
 install_profile()

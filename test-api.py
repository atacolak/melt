"""End-to-end HTTP checks against a disposable local data directory."""
import io
import json
import os
import tempfile
import threading
import urllib.error
import urllib.request
import wave
from pathlib import Path
from http.server import ThreadingHTTPServer

import server

def run():
    with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(('127.0.0.1',0), server.Handler) as api:
        server.DATA = Path(tmp)
        server.book = server.DATA/'words.json'
        host = '127.0.0.1:' + str(api.server_port)
        server.HOSTS = (host,)
        root = 'http://' + host
        threading.Thread(target=api.serve_forever,daemon=True).start()

        def call(path, body=None, *, origin=False, expected=200):
            headers = {'Content-Type':'application/json'}
            if origin:
                headers['Origin'] = root
            req = urllib.request.Request(root + path, headers=headers,
                data=None if body is None else json.dumps(body).encode())
            try:
                res = urllib.request.urlopen(req,timeout=180)
            except urllib.error.HTTPError as err:
                res = err
            with res:
                data = res.read()
                assert res.status == expected, (res.status, data[:240])
                return data, res.headers

        try:
            assert call('/anatomi/')[0] == call('/')[0]
            call('/server.py',expected=404)
            voice = json.loads(call('/library.json')[0])['starter']
            install = dict(id='studio-check',profile=voice)
            call('/v1/voices',install,expected=403)
            call('/v1/voices',dict(id='../oops',profile=voice),origin=True,expected=422)
            rev = json.loads(call('/v1/voices',install,origin=True)[0])['revision']
            call('/v1/voices',install,origin=True,expected=409)
            call('/v1/voices',dict(install,revision=rev),origin=True)
            voices = json.loads(call('/v1/voices')[0])['voices']
            assert {v['id'] for v in voices}=={'serona','studio-check'}
            body = dict(voice='studio-check',model='melt',input='Signal received. All systems are online.',response_format='wav')
            call('/v1/audio/speech',dict(body,voice='missing'),expected=422)
            call('/v1/audio/speech',dict(body,stream=True),expected=422)
            audio, h = call('/v1/audio/speech',body)
            with wave.open(io.BytesIO(audio)) as w:
                assert (w.getframerate(),w.getsampwidth(),w.getnchannels())==(24000,2,1)
                assert w.getnframes()==json.loads(h['X-Melt-Timing'])['frames']
            pcm, h = call('/v1/audio/speech',dict(body,stream=True,response_format='pcm'))
            info = json.loads(h['X-Melt-Timing'])
            assert info['segments']==2 and len(pcm)>info['frames']*2 and len(pcm)%2==0
            print('PASS: studio redirect, static boundary, voice snapshots, WAV and streamed PCM')
        finally:
            api.shutdown()
            if server.worker:
                server.worker.stdin.close()
                server.worker.wait(timeout=10)

if __name__=='__main__':
    run()

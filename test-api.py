"""End-to-end HTTP checks against a disposable local data directory."""
import io
import json
import os
import tempfile
import threading
import urllib.error
import urllib.request
import wave
import subprocess
import sys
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
            library = json.loads(call('/library.json')[0])
            voice = server.read_voice('serona-flow')
            assert library['defaultVoice'] == 'serona-flow'
            assert library['starter']['name'] == voice['name'] == 'Serona Flow'
            assert server.requested_voice({'voice':'serona'}) == 'serona-flow'
            assert server.requested_voice({}) == 'serona-flow'
            # A handoff needs no model and must preserve newlines and the exact voice.
            source = 'Signal received.\n' + 'The next sentence. ' * 100
            cli = [sys.executable, str(server.ROOT/'melt-tts'), '--url', root+'/v1/audio/speech']
            for flag in ['--voices','--list-voices','--characters','--list-characters']:
                listing = subprocess.check_output(cli+[flag],input='do not speak',text=True)
                assert 'serona' in listing and 'Kokoro'.lower() in listing and 'Serona' in listing
            assert server.worker is None
            url = subprocess.check_output(cli + ['--web'], input=source, text=True).strip()
            token = json.loads(call('/v1/readings')[0])['id']
            assert url == root + '/?read=' + token
            item, headers = call('/v1/readings/' + token)
            assert json.loads(item) == {'text':source, 'voice':'serona-flow', 'profile':voice}
            assert headers['Cache-Control']=='no-store' and server.worker is None
            call('/v1/readings', {'input':'   '}, expected=422)
            call('/v1/readings', {'input':'a' * 60001}, expected=422)
            call('/v1/readings', {'input':'Hi', 'voice':'unknown'}, expected=422)
            server.readings[token] = (0, None)
            call('/v1/readings/' + token, expected=404)
            assert json.loads(call('/v1/readings')[0])['id'] is None
            named = subprocess.check_output(cli+['--web','--sender','Reader','A new reading.'],text=True).strip().split('=')[-1]
            second = json.loads(call('/v1/readings',{'input':'Next.','sender':'Editor'})[0])['id']
            inbox = json.loads(call('/v1/readings')[0])
            assert [row['id'] for row in inbox['items']] == [named, second]
            assert [row['sender'] for row in inbox['items']] == ['Reader','Editor']
            assert json.loads(call('/v1/readings/'+named)[0])['sender']=='Reader'
            call('/v1/readings',{'input':'No.','sender':'broken\nlabel'},expected=422)
            call('/v1/readings/'+named+'/done',{},expected=403)
            call('/v1/readings/'+named+'/done',{},origin=True)
            resumed = json.loads(call('/v1/readings?after='+inbox['cursor'])[0])
            assert [row['id'] for row in resumed['items']]==[second]
            # Full queues must not evict unread messages.
            for i in range(15):
                call('/v1/readings',{'input':f'Item {i}'})
            call('/v1/readings',{'input':'One too many'},expected=422)
            assert json.loads(call('/v1/readings')[0])['items'][0]['id']==second
            assert server.worker is None
            install = dict(id='studio-check',profile=dict(voice,lex={'demo':'private'}))
            call('/v1/voices',install,expected=403)
            call('/v1/voices',dict(id='../oops',profile=voice),origin=True,expected=422)
            rev = json.loads(call('/v1/voices',install,origin=True)[0])['revision']
            call('/v1/voices',install,origin=True,expected=409)
            call('/v1/voices',dict(install,revision=rev),origin=True)
            voices = json.loads(call('/v1/voices')[0])['voices']
            assert {v['id'] for v in voices}=={'serona-flow','entropy-relay','viera-veil','pip','mira','ironwick','studio-check'}
            assert json.loads(subprocess.check_output(cli+['--voices','--json']))['voices']==voices
            library = json.loads(call('/library.json')[0])
            assert 'lex' not in library['published']['studio-check']
            assert library['voiceRevisions']['studio-check'] == rev
            controls = dict(library['published']['studio-check'], seed=voice['seed'] + 1)
            req = dict(id='studio-check', revision=rev, profile=controls, controlsOnly=True)
            updated = json.loads(call('/v1/voices', req, origin=True)[0])
            assert updated['revision'] != rev
            assert server.read_voice('studio-check')['lex'] == {'demo':'private'}
            assert server.read_voice('studio-check')['seed'] == controls['seed']
            call('/v1/voices', req, origin=True, expected=409)
            call('/v1/voices', dict(install, revision=updated['revision']), origin=True)
            body = dict(voice='studio-check',model='melt',input='Signal received. All systems are online.',response_format='wav')
            call('/v1/audio/speech',dict(body,voice='missing'),expected=422)
            call('/v1/audio/speech',dict(body,stream=True),expected=422)
            audio, h = call('/v1/audio/speech',body)
            with wave.open(io.BytesIO(audio)) as w:
                assert (w.getframerate(),w.getsampwidth(),w.getnchannels())==(24000,2,1)
                assert w.getnframes()==json.loads(h['X-Melt-Timing'])['frames']
            # The API must render a second-syllable repeat even without a
            # matching automatic candidate. Its waveform should grow.
            p = server.read_voice('pip')
            probe = dict(body, voice='word-test', input='A tiny door.')
            def directed(chance):
                rule = dict(word='tiny',syllable=1,chance=chance)
                return dict(p, values=[0 if i in (0,1,74,75,76,83) else n for i,n in enumerate(p['values'])],
                            synthesis=dict(p['synthesis'],wordStutters=[rule]))
            call('/v1/voices',dict(id='word-test',profile=directed(105)),origin=True,expected=422)
            ver=json.loads(call('/v1/voices',dict(id='word-test',profile=directed(0)),origin=True)[0])
            clean=call('/v1/audio/speech',probe)[0]
            call('/v1/voices',dict(ver,profile=directed(100),controlsOnly=True),origin=True)
            hit=call('/v1/audio/speech',probe)[0]
            assert len(hit)>len(clean)+2400
            output = server.DATA/'test.wav'
            output.write_bytes(b'previous')
            failed = subprocess.run(cli + ['--voice','missing','-o',str(output),'Signal received.'],capture_output=True)
            assert failed.returncode and b'melt-tts --voices' in failed.stderr and output.read_bytes() == b'previous'
            assert subprocess.run(cli+['--voices','-o',str(output)],capture_output=True).returncode and output.read_bytes()==b'previous'
            subprocess.run(cli + ['--voice','serona','-o',str(output),'Signal received.'],check=True)
            with wave.open(str(output)) as w:
                assert w.getframerate()==24000 and w.getnframes()>0
            pcm, h = call('/v1/audio/speech',dict(body,stream=True,response_format='pcm'))
            info = json.loads(h['X-Melt-Timing'])
            assert info['segments']==1 and len(pcm)==info['frames']*2
            long=dict(body,input=(body['input']+'\n')*8,response_format='pcm')
            full,h=call('/v1/audio/speech',long)
            stats=json.loads(h['X-Melt-Timing'])
            pcm,h=call('/v1/audio/speech',dict(long,stream=True))
            info=json.loads(h['X-Melt-Timing'])
            assert stats['segments']==info['segments']==2
            assert len(pcm)==len(full)==stats['frames']*2>info['frames']*2
            print('PASS: studio redirect, readings, expiry, static boundary, voice snapshots, atomic output, WAV and streamed PCM')
        finally:
            api.shutdown()
            if server.worker:
                server.worker.stdin.close()
                server.worker.wait(timeout=10)

if __name__=='__main__':
    run()

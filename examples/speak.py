"""Use from any local agent. Only Python's standard library is required."""
import argparse
import json
import sys
import urllib.request

def speak(text, voice='serona-flow', stream=False, base='http://127.0.0.1:8765'):
    payload = dict(model='melt', voice=voice, input=text, stream=stream,
                   response_format='pcm' if stream else 'wav')
    req = urllib.request.Request(base.rstrip('/') + '/v1/audio/speech',
        data=json.dumps(payload).encode(), headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req, timeout=180) as res:
        while chunk := res.read1(8192):
            yield chunk

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('text')
    cli.add_argument('--voice', default='serona-flow')
    cli.add_argument('--base', default='http://127.0.0.1:8765')
    cli.add_argument('--stream', action='store_true')
    for block in speak(**vars(cli.parse_args())):
        sys.stdout.buffer.write(block)
        sys.stdout.buffer.flush()

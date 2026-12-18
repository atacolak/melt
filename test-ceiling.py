"""Render both speech models with and without a pitch ceiling. No user data."""
import json
import struct
import io
import soundfile as sf
import numpy as np
import worker

def render(lang, text, limit=None):
    design = dict(follow=100, autoOsc=1, pull=0, oscHigh=490, seed=17)
    if lang == "tr":
        design.update(trShift=9, trRhythm=55, weights=[5500]+[0]*13+[4500])
    if limit is not None:
        design.update(limitPitch=1, pitchCeiling=limit)
    raw = worker.run(dict(language=lang, design=design, text=text, trace=True, v14=True))
    size, = struct.unpack_from("<I", raw)
    words = json.loads(raw[4:4+size])
    return words[0][11]['trace'], sf.info(io.BytesIO(raw[4+size:])).frames

for lang, text in [('en', 'The story goes like this. Earth is captured.'),
                   ('tr', 'Merhaba Ata, ben Serona. Sesimi duyabiliyor musun?')]:
    if lang=='tr' and (worker.turkish is None or not (worker.kikiri/'verified.pth').is_file()):continue
    orig, length = render(lang, text)
    assert 'preLimit' not in orig
    limit = int(np.clip(np.percentile([p for p in orig['f'] if p>55], 60), 75, 490))
    assert max(orig['f']) > limit
    result, capped_length = render(lang, text, limit)
    assert length == capped_length and orig['ticks'] == result['ticks']
    assert np.allclose(orig['f'], result['preLimit'], atol=.11)
    for key in ['f', 'osc']:
        assert np.allclose(np.minimum(orig[key], limit), result[key], atol=.11), key
    print(lang, 'peak', max(orig['f']), '->', max(result['f']), 'Hz, timing unchanged')

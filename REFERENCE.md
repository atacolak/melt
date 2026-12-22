# Reference-guided synthesis

Examples use the CPU installation from [Run locally](README.md#run-locally). For CUDA, substitute `.venv-melt-auto` for `.venv-melt-cpu`.

Choose a path by the material you have.

| Goal | Input | Method | What transfers to new text |
|---|---|---|---|
| Match pacing across lines | Multiple recordings with transcripts | Fit the 128 predictor values | A style bias, including pitch and noise |
| Match one performance | A recording of that line and its transcript | Estimate durations for the same symbol sequence | No durations transfer |
| Recreate a specific learned voice | A dedicated single-speaker checkpoint | Optional GLaDOS engine | Its pronunciation, rhythm and sound |
| Keep an existing voice | A saved character | Leave the profile unchanged | Its existing design |

## Repeating the rhythm experiment

Start with a working English Kokoro profile. Use recordings you have permission to process. Trim long intros and use short single-speaker takes. The manifest is a JSON list. Relative paths start at the manifest. Use separate sentences for each split. This miniature example demonstrates the format. One training example is too little to assess transfer.

~~~json
[
  {"split":"train","text":"The bell rings twice.","file":"bell.wav"},
  {"split":"train","text":"A new signal appeared.","file":"signal.wav"},
  {"split":"align","text":"Can you hear the change?","file":"question.wav"}
]
~~~

~~~sh
.venv-melt-cpu/bin/python fit_rhythm.py voices/serona-flow.json pairs.json trial-01
~~~

Use a fresh output directory. Omit train rows for alignment alone, or omit align rows to fit only a style. The command creates the applicable profiles align.json, rhythm.json and both.json. Keep your original as the control. Each clock file includes phonemes and timing estimates. Treat the output as private. A clock reveals the phonetic content of its transcript.

The guide is rendered with the original profile and the same pronunciation pipeline as the worker. Spectral features and energy are measured every 10 ms. Monotonic dynamic time warping maps cumulative guide boundaries onto the recording. The result is bounded and rounded to the 25 ms Kokoro clock. Padding and stress symbols retain their guide durations. Misread words, a different transcript and silences can throw this estimate off. Inspect the audio. The clock does not contain recorded sound, and the boundaries are estimates rather than manually verified labels.

Kokoro's decoder receives the first 128 style values. The duration predictor and the pitch and noise predictor share the second 128. The fit freezes the entire model. It updates a single style vector with 180 Adam steps from the average training style. Targets adjust the continuous duration prediction by the estimated reference to rendered duration ratio. The loss combines log duration, total length and distance from the starting style. This objective has no speaker identity term. A lower training loss can coexist with worse speaker similarity.

Run the same line in all four profiles. Then render an unseen sentence in the original and rhythm profiles. Only those two are distinct on novel text. Keep the two evaluations separate. Score recognition errors and speaker similarity independently. Never reward a forced duration match as out-of-sample predictive accuracy.

## Controls, precedence and cost

| Field in synthesis | Control and interaction |
|---|---|
| rhythmPrint, rhythmAmount | Fusion. Exactly 128 numbers. The amount runs from 0 for the donor to 100 for the fit. The duration, pitch and noise predictions can all change. |
| voicePrint, identity, identityEnd | Fusion. Identity 0–130 controls the first half. A different ending amount triggers a second decoder pass with shared excitation and a waveform crossfade. This approximates timbre movement over the take. |
| phoneClock | Articulation. Up to 20 exact phoneme keys, each with one integer per symbol plus two boundary tokens. A matching key wins over speed, spacing and vowel edits. Remove alignment to restore them. Different punctuation, dictionary or chunking can change the key. |
| rate, wordTime | Speed 70–135. Higher reads faster. Spacing 50–800 scales unpunctuated word gaps. Higher waits longer. |
| pitchEnd | Pitch. A 0 to ±12 semitone ramp before the pitch ceiling. At 100% natural span, the raw contour is independent of the centre. Above 100% an increased centre can lower the target. |
| levelEnd | Output. A 0 to −24…+6 dB ramp on both channels before final mixing, with peak protection. The final compressor or effects may alter the apparent change. |
| acoustics.eq, acoustics.response | Output. Seven octave bands from 100 Hz and 25 third-octave points from 50 Hz. Curves add in dB. Avoid compensating one with the other. Flatten each independently to diagnose colour. |
| Echo ducking | Reduces the echo during foreground speech. |

Each ramp starts over at a synthesis boundary, including a split inside a long passage. Muting a layer bypasses its fitted fields without erasing the stored design.

## Optional English GLaDOS engine

Run after the normal Kokoro installation. The shared frontend and editor still need that environment. Install on the inference host. On a split setup also copy examples/glados.json to an unused ID in the server's voices data directory.

~~~sh
uv pip install --python .venv-melt-cpu/bin/python -r requirements-glados.txt
.venv-melt-cpu/bin/python fetch_glados.py
./melt-tts --voice glados -o test.wav "The microphone test is complete."
~~~

The installer verifies pinned SHA-256 hashes, decodes data-only dictionaries, retains the upstream license and prepares the timed graph outside the repo. It preserves an existing profile with the same ID. Refresh Studio after setup. An installed profile selects engine glados, language en. The voice field is a compatibility placeholder. For a custom path set MELT_GLADOS_DIR on the installer and worker.

### What the project actually supplies

The [upstream project](https://github.com/dnhkng/GLaDOS/tree/ea018f57fac8bbdde5057b65e372ddf9ac0758a8) includes a full voice assistant. The [download list](https://github.com/dnhkng/GLaDOS/blob/ea018f57fac8bbdde5057b65e372ddf9ac0758a8/src/glados/cli.py) separates glados.onnx and the English pronunciation network from the optional Kokoro files. The adapter needs no dialogue server, wake word, speech recognizer or LLM. [Sherpa-ONNX](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/vits.html#vits-piper-en-us-glados) documents the single-speaker Piper VITS conversion.

1. The [phonemizer](https://github.com/dnhkng/GLaDOS/blob/ea018f57fac8bbdde5057b65e372ddf9ac0758a8/src/glados/TTS/phonemizer.py) combines dictionary lookup, token splitting, abbreviation handling and neural prediction for unknown words. MELT retains the pinned implementation and adds frequent positive contractions to the upstream contraction table. The GLaDOS path uses its own phonemes. Prefer spelling substitutions when editing pronunciations. Kokoro IPA labels are only visual approximations for this engine.
2. [Synthesis](https://github.com/dnhkng/GLaDOS/blob/ea018f57fac8bbdde5057b65e372ddf9ac0758a8/src/glados/TTS/tts_glados.py) uses phoneme IDs and a vector of acoustic noise, length scale and duration noise. MELT uses 0.667, 100 / rate and 0.8. The native model produces the voice at 22,050 Hz. Random sampling can change a repeat render even with the same MELT seed.
3. The local graph exposes its existing duration tensor as an extra output. Timing follows native word groups. Subword labels are interpolated, and pitch is estimated with Praat. MELT resamples to 24 kHz and applies its mixer. Start with zero machine contribution. The checkpoint already supplies character colouring. Kokoro style, pitch and duration controls are inactive here.
4. The checkpoint's training corpus and the presence of particular evaluation lines are unverified. Use new text to evaluate generalization. The upstream MIT notice is for the code. Review model, voice, character and recording permissions separately before distributing anything. No external voice weights, fitted character vectors or game recordings are included in this source package.

## Agent workflow

Use a temporary data directory and a separate loopback port for experiments. Keep profile JSON as the single source. Use the existing API for validation and recording. Start with one change and keep the baseline intact.

~~~sh
MELT_DATA_DIR="$(mktemp -d)" MELT_PORT=18765 .venv-melt-cpu/bin/python server.py
~~~

In another terminal, create a trial ID. The server rejects an existing ID without its current revision. Use a fresh ID on conflict.

~~~sh
python3 - trial-01/both.json <<'PY'
import json,sys,urllib.request
data=json.dumps(dict(id='trial-both',profile=json.load(open(sys.argv[1])))).encode()
url='http://127.0.0.1:18765/v1/voices'
req=urllib.request.Request(url,data,{'Content-Type':'application/json','Origin':'http://127.0.0.1:18765'})
print(urllib.request.urlopen(req).read().decode())
PY
./melt-tts --url http://127.0.0.1:18765/v1/audio/speech --voice trial-both -o candidate.wav "Can you hear the change?"
~~~

Optional listening uses an installed OMP CLI. The following command sends audio to the chosen provider in up to five requests. Only use with permission to share those clips. The provider must accept WAV input.

~~~sh
.venv-melt-cpu/bin/python listen_pair.py --model "$AUDIO_MODEL" reference.wav baseline.wav candidate.wav
~~~

The judge receives a level-matched reference and two anonymous clips. First it must tie identical candidates and identify the exact reference in both orders. Then the trial runs in both orders. A and B refer to the original argument order. A tie is acceptable. A failed control, a malformed response or inconsistent order gives no usable preference. Save the word-specific observations and validate them before editing the next draft. The tool never promotes a voice. One judge on one sentence is weak evidence.

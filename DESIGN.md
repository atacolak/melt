# Inside MELT

A character is a repeatable set of synthesis and mix settings. Core model weights stay fixed. The optional [reference tools](REFERENCE.md) can fit an input vector or provide an aligned symbol clock. The following layer map describes the Kokoro engine. The studio makes a passage audible at each stage so that the designer can decide which change to keep.

## What happens to a sentence

| Stage | What changes | What to listen for |
| --- | --- | --- |
| Text | The front end normalizes text, expands numbers, applies pronunciation preferences and produces phonemes. | The word itself and its syllable boundaries. |
| Fusion | One donor supplies the prosodic style vector. A weighted mixture supplies the decoder timbre vector. | Who appears to speak, separately from the cadence. |
| Articulation | Scale predicted breaks, reading speed, vowel length, phonetic detail and smoothing of the acoustic representation. | Vowels holding longer while consonants remain legible. |
| Pitch | Reshape the model's fundamental frequency and the approach to each break and restart. Apply the optional ceiling after motion. | How high the voice starts and where notes settle. |
| Motion | Control pitch transitions, inertia, quantization, hysteresis and overshoot. | Whether the voice slides or steps between notes. |
| Vibration | An oscillator follows the designed pitch. Resonance shapes how the machine channel carries the speech spectrum. | The mechanical texture and whether it persists through word endings. |
| Stutter | Plan repeats from phoneme candidates, probabilities, word frequency, minimum gaps and a seed. | Which syllable catches, and how a tape repeat differs from a longer vowel. |
| Output | Process the lead and echo buses, then mix the result. | Space, modulation, reflection and final level. |

The 230 Hz ceiling limits the fundamental when enabled. It leaves higher harmonics, unvoiced consonants and the duration plan intact. It is off in the included Serona preset. The machine path uses voicing confidence to estimate pitch and carries effect texture into audible releases.

## The Serona listening experiment

The review recording uses one English passage throughout. It captures the studio's output directly. Durations below refer to the video, rounded to the nearest second. The first ten examples replay the opening, with a longer excerpt for the first substantial pause. The final pass plays the saved character in full.

| Time | Change |
| --- | --- |
| 00:00 | All layers off, no selected timbre sources, silent setup |
| 00:03 | Kore for rhythm and timbre |
| 00:07 | Add Onyx, preserving the relative share of Kore |
| 00:11 | Add Emma. The mix reaches 43.72% Kore, 12.56% Onyx and 43.72% Emma |
| 00:14 | Enable pauses and 90% speed |
| 00:20 | Enable articulation, first vowel +75% |
| 00:24 | Apply stepped pitch |
| 00:28 | Quantize motion on a 300-cent grid |
| 00:34 | Enable vibration at 88% and its nested resonance layer |
| 00:37 | Add a tape repeat |
| 00:41 | Add 8% room reverb and 8% echo |
| 00:46 | Revert to the saved Serona profile. Pauses and resonance are bypassed |

[voices/serona-flow.json](voices/serona-flow.json) stores the settings and bypasses together. The review passage and the private browser dictionary are separate from that profile. The repository uses original short example passages so that someone can try the studio without a private reading library.

## Integration boundaries

- The editor, mixer and transcript share one active character, transport, selection and undo surface. Interface translation is independent of the model and playback clock.
- A local browser save stays in that browser. Publishing a named copy through the API panel writes an independent JSON snapshot to the server's data directory. An update must match the current revision. Browser renames do not break an existing agent's voice ID.
- The browser and the headless renderer use [the same planning rules](web/shared.js) and [the same effects engine](web/engine.js). [profile.cjs](profile.cjs) resolves bypassed layers before inference and the worker caches the resulting plan. Synthesis can vary with text, dictionary state, device and segmentation.
- [frontend.py](frontend.py) handles English text. [chat_en.py](chat_en.py) expands standalone shorthand in prose. Explicit pronunciation entries take precedence. The existing English parser maps optional asides to pairs of comma indices before synthesis. [anatomy.py](anatomy.py) edits timing, conditioning and pitch inside Kokoro. [mixland.py](mixland.py) builds the machine channel. [worker.py](worker.py) holds the model, serializes inference and reuses a Node process for headless effects.
- [server.py](server.py) exposes the HTML application and speech endpoint. It can start the worker locally or communicate with it over SSH. The worker exits after six minutes without a request. The next request loads the model again.
- Adding a new neural backend would require an adapter for tokenization, predicted durations, pitch and energy curves, style embeddings and decoding. The current release ships one English backend. No general model importer or voice cloning is included.

## Measurements

One Linux setup used a laptop HTTP server and an RTX 4070 worker connected over SSH. The client ran on the laptop. The voice was the original English Serona in that build. These measurements predate Serona Flow. Each mode received one warm-up and seven timed requests for the same two short sentences, “Signal received. All systems are online.”

| Request | First 1,024 audio bytes, median | Completion, median | Audio produced |
| --- | ---: | ---: | ---: |
| One WAV | 136.7 ms | 136.9 ms | 3.328 s |
| Two phrases, raw PCM | 87.3 ms | 186.6 ms | 3.952 s |

First PCM delivery ranged from 84.8 to 103.3 ms. A separate cold request took about 7 seconds. These numbers include the local HTTP call and remote inference. They exclude language-model response time, playback buffering and speaker latency. A loaded GPU can cause CPU fallback.

Streaming produces each phrase independently. It can deliver a first response sooner, at the cost of another synthesis pass and different pauses. Use a single render for comparisons that depend on exact pacing. An agent receiving incremental text should send complete clauses, play them in order and discard queued audio on interruption.

## Release checks

The API test uses temporary state. It validates voice installation, revision conflicts, hidden server files, unknown voices, WAV format and streamed PCM. Separate tests cover repeat probability, pronunciation previews, final consonants, silence, timing and pitch ceilings. The browser workflow was exercised in Chrome and Firefox with a private reading library and temporary browser profiles.

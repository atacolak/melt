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

## Listen to Serona Flow

**Serona Flow · 2:53** &nbsp; Turn on sound to hear the same sentence change one layer at a time.

https://github.com/user-attachments/assets/2c0ce8f4-2fa1-4612-b575-b61e8263257f

[Download MP4](https://github.com/atacolak/melt/releases/download/v31.3/MELT-Serona.mp4) · [English captions](docs/MELT-Serona.en.srt) · [Türkçe](docs/MELT-Serona.tr.srt) · [Serona Flow & Pip · 1:30](README.md)

The walkthrough uses the bundled [Serona Flow](voices/serona-flow.json) and the fifth entry in [the English examples](examples/english.json). The reader can combine short entries. To get exactly the same line, paste this into **Edit**, press Enter and choose **Passage**.

> Emergent planetary networks turn a tiny pulse into a conversation between distant machines.

Start with **Layers → All off**. Enable the next switch on each pass. Keep the other switches on and restore the saved values after each contrast. The film combines Studio captures, animated pointers, direct audio exports and explanatory graphics. Short machine comparisons are level matched. The first and last full passes let you judge the character in context.

| Time | Listen for |
| --- | --- |
| 0:00 | Kore with all seven layers bypassed. |
| 0:08 | Fusion keeps Kore’s rhythm. Timbre is 43.72% Kore, 12.56% Onyx and 43.72% Emma. |
| 0:16 | Articulation adds 55–75% to stressed vowels. Compare 70% and 135% speed, then −60% and +180% vowel length at 100% speed. |
| 0:41 | Pitch splits four words at primary stress. Compare a 150 Hz fixed centre, natural inflection at 100% and a +4 st step. |
| 1:08 | Motion brings the pitch onto a 300-cent grid. Listen with both interval and hold at zero, then restore 300 and 55. |
| 1:26 | Vibration introduces eight harmonics. Compare 75%, 100% and 91% machine. |
| 1:48 | Stutter catches the vowel in “Emergent”. This take repeats about 53 ms once after a 5 ms gap. |
| 2:03 | Output adds chorus, ring modulation, 8% reverb and an 8% echo delayed by 120 ms. |
| 2:11 | Direct selection changes the pace of “tiny pulse” alone. |
| 2:21 | Try another line with all layers on. Listen to “make” and the closing question. |
| 2:44 | Serona Flow with the local edit removed and the saved settings restored. |

### How pitch and motion interact

1. **Pitch centre** picks the region used to estimate the centre. Choose Passage, Sentence, Comma group, Word, Syllable or Step. The estimate uses the median of voiced frames in semitones.
2. **Auto centre** interpolates from **Fixed pitch** to the local estimate. Serona moves 89% of the way from 201 Hz towards each word’s median on a logarithmic scale.
3. **Step** reveals **Down / up**. An eligible word has a vowel before its first primary stress and at least three voiced 80 Hz frames on each side of the split. The pattern seed, token position and phoneme string determine separate draws for probability and interval. A range of −4 to 0 st can go down by a fractional amount. Setting both ends to +4 gives each successful draw +4. The two centres preserve the original centre when weighted by voiced frame count.
4. **Natural inflection** returns a fraction of the original melody around each centre. At 0% the target stays on the centre before drift. At 100% the raw target follows the model and the centre cancels out. Motion, drift, asides and final gestures can still change the result.
5. **Motion** rounds the target relative to each local centre. Moving off a held note takes a displacement greater than half the interval plus **Hold note**. For Serona that is 150 + 55 = 205 cents. The ±125 cent slow drift alone cannot cross that threshold from the centre. A new pitch group can still establish a new centre. The grid spacing does not prescribe the size of the step at a word boundary.
6. **Hold last word** pulls the closing pitch towards its centre. Serona reduces the final interval by 20%. The requested +4 st becomes +3.2 on “machines”. Question gestures act separately and an optional ceiling limits the result.

In the recorded main line the logged intervals after the closing adjustment are “Emergent” −3.03, “conversation” −3.20, “between” −0.20 and “machines” −1.79 st. These are control values. The recorded second line, “I think we can make it. Are you staying?”, has zero eligible splits. Changing only the interval to +4 produced identical WAVs. The question still rises.

### From the model to the machine

Kokoro’s style input has two 128-value halves. The decoder receives a weighted timbre vector. The predictor receives the rhythm donor’s vector. [The synthesis code](anatomy.py) edits phoneme durations in 25 ms units, then computes the pitch and energy curves. At 70% speed the speech durations scale by about 100/70 before rounding. Punctuation and targeted vowel holds have their own rules. An active contextual hold replaces the general vowel adjustment for that vowel.

[The machine channel](mixland.py) generates harmonics and shapes them with the spectral envelope of the speech. It retains speech detail, especially at high frequencies. Follow pitch uses local anchors for the oscillator. Serona uses 85% pull, a 65–300 Hz range and eight harmonics. The extra Resonance controls are bypassed in this preset.

The two channels are levelled separately. At 91%, the lead uses 0.09 × decoder + 0.91 × machine before the remaining effects. These are amplitude coefficients. The choice of 91% leaves a little direct speech in the mix. Listen to consonants and sustained vowels to decide whether you prefer 75%, 91% or 100%. All three are character choices.

### What belongs to a line

[Word direction](web/direction.js) stores changes against the current character and script in memory. The renderer keeps sentence context, obtains an alternate take and substitutes only the marked words. It aligns both 24 kHz channels, 80 Hz pitch curves and 40 Hz duration ticks. Boundary fades stay inside the edit for up to 6 ms. The result then goes through the repeat plan and effects. A new synthesis setting can require another pass over the passage.

In the film, slowing “tiny pulse” to 70% extends the marked words from 925 to 1,300 ms. Including the separator, “into” moves 400 ms later. On the recorded take, both pre-effect channels outside the range matched the original sample for sample after alignment. Final playback can include effect tails or a different repeat schedule. Keep the WAV for the performance and the JSON for future readings.

## Integration boundaries

- The editor, mixer and transcript share one active character, transport, selection and undo surface. Interface translation is independent of the model and playback clock.
- A local browser save stays in that browser. Using **Use voice → Connect an app** to install a named copy writes an independent JSON snapshot to the server's data directory. An update must match the current revision. Browser renames do not break an existing agent's voice ID.
- The browser and the headless renderer use [the same planning rules](web/shared.js) and [the same effects engine](web/engine.js). [profile.cjs](profile.cjs) resolves bypassed layers before inference and the worker caches the resulting plan. Synthesis can vary with text, dictionary state, device and segmentation.
- [frontend.py](frontend.py) handles English text. [chat_en.py](chat_en.py) expands standalone shorthand in prose. Explicit pronunciation entries take precedence. The existing English parser maps optional asides to pairs of comma indices before synthesis. [anatomy.py](anatomy.py) edits timing, conditioning and pitch inside Kokoro. [mixland.py](mixland.py) builds the machine channel. [worker.py](worker.py) holds the model, serializes inference and reuses a Node process for headless effects.
- [server.py](server.py) exposes the HTML application and speech endpoint. It can start the worker locally or communicate with it over SSH. The worker exits after six minutes without a request. The next request loads the model again.
- Adding a new neural backend would require an adapter for tokenization, predicted durations, pitch and energy curves, style embeddings and decoding. Kokoro is the default English backend. The optional [GLaDOS adapter](REFERENCE.md) exposes a smaller set of controls. There is no general model importer.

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

[The word direction test](test-direction.py) checks live playback, local timing, undo, overlap resolution, exported audio, comparison and character isolation.

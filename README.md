# MELT 30.3

[Reference fitting, alignment, GLaDOS, agent trials and listening controls](REFERENCE.md)

A local voice studio built on Kokoro. Start with a sentence, give it a voice, then decide how it moves through pitch, timing, repetition and resonance. Save a character and let an application speak with that same design.

**Serona Flow** is the default in the studio, CLI and speech API. The old ID `serona` still selects Flow unless you install a custom voice with that ID. Kore sets the rhythm. The decoder blends timbre from Kore (43.72%), Onyx (12.56%) and Emma (43.72%). A stepped pitch curve, longer vowels, a 91% machine mix and occasional tape repeats give the voice its character. **Pitch → Steps and ending** offers **Gentle** (−2 to +3 semitones, the default) and **Fall** (−8 to 0). These shortcuts change only the two endpoints.

[Studio guide](#design-a-voice) · [Agent integration](#connect-an-agent) · [How the synthesis works](DESIGN.md) · [Measurements](DESIGN.md#measurements)

## Run locally

Tested on Linux with Python 3.12, Node.js 18, CPU and NVIDIA CUDA. Install Git, Node.js, eSpeak NG and a Python 3.12 environment. FFmpeg is used only for MP3. The setup below uses uv. The initial install needs network access for Python packages, spaCy and the Kokoro weights.

```sh
# Run from the unpacked MELT directory
uv venv --python 3.12
uv pip install -r requirements.txt
.venv/bin/python fetch_model.py
.venv/bin/python server.py
```

Open [MELT](http://127.0.0.1:8765/) in Chrome or Firefox. The first render initializes the language pipeline and model. After setup, synthesis can run offline. The fetcher checks the model and all 14 voice packs against [model.sha256](model.sha256). Weights, private recordings, custom reading material and personal dictionaries are excluded from Git.

## Read aloud

Open [Read aloud](http://127.0.0.1:8765/?read) to type, paste or open a text file. Use **Ctrl/Command + Enter** to play it once in the selected design. Long lines split into passages. Pause to hold the current position, click a word to seek, or press **■** to stop and rewind. Use **Edit text** to make changes or **Back to script** to leave the temporary reading. The **Apply** action explicitly replaces the browser script. WAV export covers the current rendered passage.

### Read chat shorthand and asides

English prose expands common shorthand before phonemization. For example, `btw`, `ngl`, `tbh` and `tbf` become “by the way”, “not gonna lie”, “to be honest” and “to be fair”. See [chat_en.py](chat_en.py) for the vocabulary and lowercase-only forms. Some informal expansions include profanity. A local pronunciation or spelling takes precedence. Inline code, paths, usernames and URLs are excluded from this expansion. Unknown abbreviations follow the normal English front end.

Use **Articulation → Presets → Relay** with `The result is, tbh, surprising.` It varies the final vowel before both commas independently (+24 to +48%) and lowers each detected aside by 2–3 semitones. English detection uses discourse markers and short inserted clauses within a single synthesis passage. It may miss uncommon phrasing. Click a detected aside or vowel to audition it. Try **Veil** for a lighter aside with lengthened boundary vowels (+55 to +85%).

### Articulation templates

Open **Articulation → Presets**. Each button replaces only the articulation layer, including both ends of every range. Fusion, pitch, the take seed and layer switches stay in place.

- **Model** restores neutral timing, phonetic detail and dynamics.
- **Flow** draws out stressed vowels and spaces the sentences.
- **Relay** uses quick, distinct syllables and lower asides. The full Entropy · Relay character uses Lewis rhythm, stepped pitch and occasional tape repeats.
- **Veil** connects syllables and leans into commas. The full Viera · Veil character uses Nova rhythm and questions that rise and settle.

Use the layer’s **Save as** to create a named preset in this browser. Each save creates a separate button. These templates stay intact when you save a shared voice.

### Direct vowel holds

| Control | What Kokoro changes before decoding |
| --- | --- |
| Vowel selection and Vowel length | A range for stressed, first, last, all or one chosen vowel. Two equal endpoints give the old fixed amount. |
| Before a comma | The final vowel preceding a comma, semicolon or colon. |
| Number list | The last vowel before a comma in a recognized numeric series. |
| Sentence ending | The last vowel before a full stop, exclamation or question mark. |
| Aside vowels and Aside pitch | Two independent vowel duration draws at the boundaries and one pitch shift inside the aside. |

Percentages scale the planned vowel duration, after speed changes. A 100 ms vowel with a 50% lift lasts 150 ms. The duration grid is 25 ms, so distinct draws can result in the same duration. The narrower context wins. For instance, a number list overrides a comma, which overrides the general vowel setting. A 0–0 context range inherits the broader setting. **New take** redraws these values and also changes other seeded effects. Identical text and seed give repeatable draws.

Older character snapshots retain active fixed offsets for compatibility. Bypassed timing stays neutral. Choose **Articulation → Presets → Model** to return the whole layer to its neutral settings. A contextual vowel hold overrides the old final-vowel stretch. An aside hold also supersedes the old additional aside gap.

### Keep edits while listening

Unsaved changes persist for the lifetime of the tab. The editor keeps working copies for named characters and separate copies for received voice IDs. For the same published voice, new messages reuse the listener's edits regardless of sender. A newly published snapshot takes precedence over a stale draft. Return to the script to resume the editor. Reset restores the baseline. Save explicitly if the changes should survive closing the tab.

### Shape a question

In **Pitch → Questions**, choose all questions, questions with or without a comma, or off. The comma must be in the same sentence and synthesis passage. Probability is a repeatable draw per eligible question. **New take** changes the seed. Choose **Rise** for a high ending, **Step** for a two-note change, or **Rise and settle** for an internal peak. **Lift** sets the interval in semitones. **Gesture length** sets the maximum time inside the final voiced word. The gesture cannot add a voiced word to silence.

Designs with Pitch enabled default to Rise at four semitones over at most 250 ms, with 100% probability. Switch Question tone off to keep the old contour. The source and Pitch bypass remain neutral. The following oscillator tracks the gesture at its own pitch. Pitch ceilings still apply. Click a question under the controls to audition it.

### Direct the timing

**Articulation → Timing** owns reading speed and the duration ranges for commas, sentence boundaries, number lists and paragraphs. Each draw scales the predicted duration of the punctuation and any following separator, before Kokoro recomputes pitch and energy. A range of 80–120% maps 250 ms to 200–300 ms. 100–100 keeps the prediction. Each token retains at least one 25 ms step. Small draws can round to the original length. The readout shows planned time. Perceived silence also depends on the last sound and the next onset. The optional legacy output mixer can add extra silence separately.

**Pitch → Approach / Restart** bends up or down across the last or first voiced frames of a clause after pitch quantization. Restart needs a following clause within the take. The following oscillator receives the interval too. Pitch limits still apply.

Click **?** beside a control. Examples use the current design and dictionary. Toggle A/B to isolate that control, switch examples, or try a suggested value without changing the character.

Under **Vibration → Timbre and resonance**, **Vowel tail** is optional. It only acts on an identified high-frequency release after a stretched terminal vowel. A 65% trial sustains the current oscillator for roughly two thirds of the measured periodic vowel core, rounded to 5 ms and bounded by the available tail. The original profile uses 0. Clean decays and final consonants keep their existing rendering.

Hover over a loop marker or its underlined word to see the original sound pair, base probability, rarity adjustment, draw and tape setting. Word eligibility is one minus the product of candidate miss probabilities after the phone filter. Vowel strength and minimum spacing can still exclude a candidate. Rarity adjusts odds, so a probability already at 0 or 100% stays there.

For web readings, use a new line to start a passage intentionally. **Articulation → Paragraph** applies at explicit line boundaries after punctuation. Within a line, the editor splits text longer than 170 UTF-16 units at the last suitable punctuation followed by whitespace. If that would yield fewer than 70 units, it tries the last space, then a hard split. Automatic wraps do not request paragraph time. Direct PCM streaming uses its own phrase boundaries.

```sh
printf '%s\n' "I'd start here. Are you ready?" "Then continue." | ./melt-tts --web --sender editor
```

Use double quotes around shell arguments containing apostrophes, or pipe plain text on stdin.

### Queue a reading from an agent

Pipe a text file or pass text as a single argument. Identify the sender separately from the voice.

```sh
./melt-tts --web --sender editor --voice serona-flow "Signal received."
./melt-tts --web --sender researcher --voice serona-flow < notes.txt
```

In an open studio, the queue appears above the transport. Select **Play** beside a message, expand **Queue** to inspect pending readings, or use × to remove a message. **Back to script** restores the previous design and playback position. The printed URL is a fallback when no studio is open. [Agent instructions](skills/melt-tts/SKILL.md) describe the same workflow.

**Live listening** plays pending and new readings in order. Use **Senders** to choose **All** or select exact names such as `agy` and `omp`, then press **Connect**. Names are case-insensitive, self-reported labels. A named selection leaves other senders and unlabelled readings available for manual playback. Those items still count toward queue capacity.

**Reconnect on open** remembers your selection and attempts to reacquire audio on the next visit. If your browser blocks playback, click **Live listening** once. Pause holds the current message. Stop rewinds and disarms live listening. Skip finishes the current item and advances in live mode. One tab per browser profile and origin can hold the live listening lock. Manual playback stays available. No microphone is used.

The server keeps up to 16 readings in memory for one hour. Restarting invalidates links. Completed messages leave the queue and can be evicted to make room. When all 16 are pending, the next submission returns an error. Each accepts up to 60,000 UTF-16 code units. Language and model limits still apply per passage. The sender label is self-reported. Local clients can access these readings.

## Design a voice

1. Open **Script**, enter the text and apply it. Each line starts a passage. Use **Current passage** for a quick edit. Restore the included reading whenever you like.
2. Select a character or start a draft. In **Fusion**, pick the rhythm donor and add voices to the timbre mix. The other weights automatically share the remainder.
3. Drag across the graph to loop a selection. Click the passage number to isolate a single passage. Compare **A** (source or saved reference) and **B** (design). Use **New take** for another interpretation. The spectrogram and WAV export use the processed audio.
4. Tune individual layers. Their switches bypass processing while retaining settings. The mixer also exposes output timing and the lead and echo buses. Shift-click a word to try a respelling in context before saving it.
5. **Save** or **Ctrl+S** updates the selected character. Under **Shared voices · CLI & API**, the next agent or CLI request uses the saved settings. **Save as** creates an independent browser copy. The pencil renames browser copies. Use **API → JSON** to carry a character between browsers. The exported file excludes the local dictionary.
6. **API → Use for API** publishes a snapshot of design B to this machine. The speech endpoint keeps using it while you experiment. Choose a new ID to keep two versions. The interface language switches live and is independent of speech.

**Ctrl+Z** undoes a design edit. **Ctrl+Y** or **Ctrl+Shift+Z** redoes it. Each character has separate history in the open tab. Dragging a slider counts as one edit. Text fields keep browser undo. Saved characters retain unsaved controls as drafts in this browser. **Revert** returns to the saved settings. **Save as** moves the edited sound to a new name and leaves the previous character intact.

In **Articulation**, stressed vowels follow primary and secondary phoneme marks. A range of +75 to +75 reproduces a fixed +75% stretch. Negative values shorten vowels. Zero on both ends keeps the model duration for the general rule. A nonzero contextual rule takes priority. In **Timing**, a stop includes the following separator. It may contain sound, so listen for unwanted syllables when increasing the percentage.

## Connect an agent

A harness can invoke the CLI, send an HTTP request or use the [Python client](examples/speak.py). Start the server first. All three use the same synthesis worker.

```sh
./melt-tts --voices
./melt-tts --voices --json
./melt-tts --voice serona-flow --timing -o voice.wav "Signal received."
python3 examples/speak.py "I can hear you." --voice serona-flow > reply.wav
```

`--voices` (also `--characters` or `--list-voices`) lists installed API snapshots. Browser characters appear here once published. Select a shared voice or open `/?voice=serona-flow`. **Save** updates its sound under the existing ID, preserving the voice’s pronunciation and script options. **Save as** keeps a private browser copy. Use **API** to include new script options or assign another ID. If another tab saved first, save your work under a separate name before reloading.

Use `-o` for a file. It writes to a temporary file and replaces the destination on success. With shell redirection, the shell truncates a destination before the command starts. Ctrl+C cancels the local wait. A request already on the GPU may finish in the background.

For a tool that accepts speech requests, configure the base URL as `http://127.0.0.1:8765/v1`, model `melt`, voice `serona-flow` and format `wav`. This implements a subset of the OpenAI-style speech API.

```sh
curl -fsS http://127.0.0.1:8765/v1/audio/speech \
  -H 'Content-Type: application/json' \
  -d '{"model":"melt","voice":"serona-flow","input":"Signal received.","response_format":"wav"}' \
  -o voice.wav
```

For a conversation, provide completed clauses from the language model as they arrive. Keep the audio sink open. Stop playback and close the response if the user interrupts. Pass text to the CLI over stdin or as an argument vector. Never construct shell code from generated speech.

```sh
./melt-tts --voice serona-flow --stream "Signal received. All systems are online." \
  | ffplay -loglevel error -nodisp -autoexit -f s16le -ar 24000 -ac 1 -
```

```python
from examples.speak import speak

def say(text, sink):
    for pcm in speak(text, voice="serona-flow", stream=True):
        sink.write(pcm)  # mono, 24 kHz, signed 16-bit little endian
```

| Request | Behavior |
| --- | --- |
| `POST /v1/readings` | Submit `input`, `voice` and optional `sender` (48 printable characters). The CLI supports `--sender` and `MELT_SENDER`. |
| `GET /v1/readings` | Ordered pending `items`, latest `id` and `cursor`. Use `?after=<cursor>` to wait up to 24 seconds for changes. Append `/<id>` to retrieve one reading with its voice snapshot. |
| `POST /v1/readings/<id>/done` | Same-origin studio request to finish or dismiss the reading. |
| `GET /v1/voices` | Installed voice IDs, languages, engines and revisions |
| `POST /v1/audio/speech` | `input` up to 1,200 characters. Choose `wav`, `mp3` (default) or raw `pcm`. Speed is controlled by the character. |
| `stream: true` with `response_format: "pcm"` | HTTP chunks as each phrase finishes. Network reads may split or combine phrases. |
| `POST /v1/pronunciations` | List entries, suggest, preview, save or remove a spelling. The CLI wraps these actions. |
| `X-Melt-Timing` | Per-stage measurements for a completed request or the first streamed phrase |

Streaming works at phrase boundaries. Long quoted or marked-up spans can stay together. Keep requests short enough to fit the model's 490-symbol phoneme budget per synthesis pass. Segment boundaries can change rhythm and the duration of the result. A server worker handles one inference at a time. Requests can queue.

### Teach a pronunciation

```sh
./melt-tts --suggest technocapital
./melt-tts --try technocapital "techno capital" "A technocapital singularity." > trial.wav
# After the listener approves the reading
./melt-tts --learn technocapital "techno capital"
./melt-tts --lexicon
./melt-tts --forget technocapital
```

Shift-click a word and choose **Spelling** or **IPA · Kokoro**. The phonetic field accepts Kokoro symbols and common IPA sequences such as /aɪ/, /oʊ/ and /tʃ/. The trial shows the converted phones. Only **Save B** writes to the shared dictionary. A draft survives closing the editor in the same page. A hyphenated term is an exact whole word. Ordinary hyphens, Unicode hyphens and non-breaking hyphens match. Spaced, joined and inflected forms stay independent.

An agent can send `{"action":"preview","term":"techno-capital","format":"phonetic","spelling":"/tˈɛknoʊ kˈæpɪtəl/"}` to `POST /v1/pronunciations`. Use the same fields with `action` set to `save` and the current dictionary revision to persist a confirmed trial.

A preview leaves the dictionary alone. Saved spellings are shared by the editor and speech endpoint. A character's explicit local overrides take precedence.

### Runtime and scope

- The server binds to loopback. It trusts local clients and has no authentication. Keep it private. On a different machine use an SSH tunnel, or run the standard-library HTTP server on the client with a remote inference worker.
- `MELT_PORT` defaults to 8765. `MELT_DATA_DIR` defaults to `~/.local/share/melt`. `MELT_MODEL_DIR` defaults to `~/.local/share/melt-kokoro/en`. `MELT_LEXICON` can override the pronunciation file.
- `MELT_WORKER` optionally specifies a fixed command such as `ssh -T gpu-host /opt/melt/.venv/bin/python /opt/melt/worker.py`. Use matching code on both hosts. Keep stdout free for the binary protocol.
- The base engine is English Kokoro-82M. The optional [GLaDOS adapter](REFERENCE.md) has a smaller control set. A backend needs compatible phoneme, duration, pitch, style and decoder internals for full control. A model that returns only audio cannot expose all these layers.
- Model and voice sources are in [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Review upstream terms for any distribution. This repo carries no grant of rights for external texts or weights.

## Verify

```sh
node test-repeat.cjs
.venv/bin/python test-service.py
.venv/bin/python test-release.py
.venv/bin/python test-questions.py
.venv/bin/python test-chat.py
.venv/bin/python test-articulation.py
.venv/bin/python test-ceiling.py
.venv/bin/python test-api.py
.venv/bin/python test-303.py
```

The API and pitch ceiling checks use installed model weights. The API test runs with temporary data and checks redirects, reading expiry, snapshot conflicts, atomic file output, WAV decoding and multi-phrase PCM delivery.

Optional UI checks use a fresh Firefox context. With the studio running and Playwright Firefox installed, run `python test-studio.py`. Set `MELT_STUDIO_URL` for another local port.

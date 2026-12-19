# MELT

A local voice studio built on Kokoro. Start with a sentence, give it a voice, then decide how it moves through pitch, timing, repetition and resonance. Save a character and let an application speak with that same design.

**Serona** is included. Kore sets the rhythm. The decoder blends timbre from Kore (43.72%), Onyx (12.56%) and Emma (43.72%). A stepped pitch curve, longer vowels, an 88% machine mix and occasional tape repeats give the voice its character.

[Studio guide](#design-a-voice) · [Agent integration](#connect-an-agent) · [How the synthesis works](DESIGN.md) · [Measurements](DESIGN.md#measurements)

## Run locally

Tested on Linux with Python 3.12, Node.js 18, CPU and NVIDIA CUDA. Install Git, Node.js, eSpeak NG and a Python 3.12 environment. FFmpeg is used only for MP3. The setup below uses uv. The initial install needs network access for Python packages, spaCy and the Kokoro weights.

```sh
git clone https://github.com/atacolak/melt.git
cd melt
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

Use **Articulation → Presets → Asides** with `The result is, tbh, surprising.` It varies the final vowel before both commas independently (+35 to +80%) and lowers each detected aside by 1–3 semitones. This works with Pauses off. English detection uses discourse markers and short inserted clauses within a single synthesis passage. It may miss uncommon phrasing. Click a detected aside or vowel to audition it. On a voice that already stretches stressed vowels, try **Long asides** (+80 to +135%) to make the difference clearer.

### Direct vowel holds

| Control | What Kokoro changes before decoding |
| --- | --- |
| Vowel selection and Vowel length | A range for stressed, first, last, all or one chosen vowel. Two equal endpoints give the old fixed amount. |
| Before a comma | The final vowel preceding a comma, semicolon or colon. |
| Number list | The last vowel before a comma in a recognized numeric series. |
| Sentence ending | The last vowel before a full stop, exclamation or question mark. |
| Aside vowels and Aside pitch | Two independent vowel duration draws at the boundaries and one pitch shift inside the aside. |

Percentages scale the planned vowel duration, after speed changes. A 100 ms vowel with a 50% lift lasts 150 ms. The duration grid is 25 ms, so distinct draws can result in the same duration. The narrower context wins. For instance, a number list overrides a comma, which overrides the general vowel setting. A 0–0 context range inherits the broader setting. **New take** redraws these values and also changes other seeded effects. Identical text and seed give repeatable draws.

The previous final-vowel stretch and fixed aside settings remain under **Pauses → Legacy vowel and aside controls**. A matching vowel range replaces the old final-vowel stretch at that boundary. An active aside-vowel range also replaces the old fixed extra aside gap. Ordinary punctuation settings still apply if you enable Pauses.

### Keep edits while listening

Unsaved changes persist for the lifetime of the tab. The editor keeps working copies for named characters and separate copies for received voice IDs. For the same published voice, new messages reuse the listener's edits regardless of sender. A newly published snapshot takes precedence over a stale draft. Return to the script to resume the editor. Reset restores the baseline. Save explicitly if the changes should survive closing the tab.

### Shape a question

In **Pitch → Questions**, choose all questions, questions with or without a comma, or off. The comma must be in the same sentence and synthesis passage. Probability is a repeatable draw per eligible question. **New take** changes the seed. Choose **Rise** for a high ending, **Step** for a two-note change, or **Rise and settle** for an internal peak. **Lift** sets the interval in semitones. **Gesture length** sets the maximum time inside the final voiced word. The gesture cannot add a voiced word to silence.

Designs with Pitch enabled default to Rise at four semitones over at most 250 ms, with 100% probability. Switch Question tone off to keep the old contour. The source and Pitch bypass remain neutral. The following oscillator tracks the gesture at its own pitch. Pitch ceilings still apply. Click a question under the controls to audition it.

### Direct the timing

Kokoro predicts token durations even with **Pauses** off. Its controls adjust the plan before synthesis in 25 ms increments. Sentence, comma and paragraph settings are offsets. The audible gap includes the final release and the next onset.

For web readings, use a new line to start a passage intentionally. With Pauses enabled, **Paragraph gap** applies at explicit line boundaries after punctuation. Within a line, the editor splits text longer than 170 UTF-16 units at the last suitable punctuation followed by whitespace. If that would yield fewer than 70 units, it tries the last space, then a hard split. Automatic wraps do not request paragraph time. Direct PCM streaming uses its own phrase boundaries.

```sh
printf '%s\n' "I'd start here. Are you ready?" "Then continue." | ./melt-tts --web --sender editor
```

Use double quotes around shell arguments containing apostrophes, or pipe plain text on stdin.

### Queue a reading from an agent

Pipe a text file or pass text as a single argument. Identify the sender separately from the voice.

```sh
./melt-tts --web --sender editor --voice serona "Signal received."
./melt-tts --web --sender researcher --voice serona < notes.txt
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
5. **Save** stores a browser character. **Save as** makes a copy. The pencil renames the selected character. Use **API → JSON** to carry a character between browsers. The exported file excludes the local dictionary.
6. **API → Use for API** publishes a snapshot of design B to this machine. The speech endpoint keeps using it while you experiment. Choose a new ID to keep two versions. The interface language switches live and is independent of speech.

## Connect an agent

A harness can invoke the CLI, send an HTTP request or use the [Python client](examples/speak.py). Start the server first. All three use the same synthesis worker.

```sh
curl -fsS http://127.0.0.1:8765/v1/voices
./melt-tts --voice serona --timing -o voice.wav "Signal received."
python3 examples/speak.py "I can hear you." --voice serona > reply.wav
```

Use `-o` for a file. It writes to a temporary file and replaces the destination on success. With shell redirection, the shell truncates a destination before the command starts. Ctrl+C cancels the local wait. A request already on the GPU may finish in the background.

For a tool that accepts speech requests, configure the base URL as `http://127.0.0.1:8765/v1`, model `melt`, voice `serona` and format `wav`. This implements a subset of the OpenAI-style speech API.

```sh
curl -fsS http://127.0.0.1:8765/v1/audio/speech \
  -H 'Content-Type: application/json' \
  -d '{"model":"melt","voice":"serona","input":"Signal received.","response_format":"wav"}' \
  -o voice.wav
```

For a conversation, provide completed clauses from the language model as they arrive. Keep the audio sink open. Stop playback and close the response if the user interrupts. Pass text to the CLI over stdin or as an argument vector. Never construct shell code from generated speech.

```sh
./melt-tts --voice serona --stream "Signal received. All systems are online." \
  | ffplay -loglevel error -nodisp -autoexit -f s16le -ar 24000 -ac 1 -
```

```python
from examples.speak import speak

def say(text, sink):
    for pcm in speak(text, voice="serona", stream=True):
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

A preview leaves the dictionary alone. Saved spellings are shared by the editor and speech endpoint. A character's explicit local overrides take precedence.

### Runtime and scope

- The server binds to loopback. It trusts local clients and has no authentication. Keep it private. On a different machine use an SSH tunnel, or run the standard-library HTTP server on the client with a remote inference worker.
- `MELT_PORT` defaults to 8765. `MELT_DATA_DIR` defaults to `~/.local/share/melt`. `MELT_MODEL_DIR` defaults to `~/.local/share/melt-kokoro/en`. `MELT_LEXICON` can override the pronunciation file.
- `MELT_WORKER` optionally specifies a fixed command such as `ssh -T gpu-host /opt/melt/.venv/bin/python /opt/melt/worker.py`. Use matching code on both hosts. Keep stdout free for the binary protocol.
- The release targets English Kokoro-82M. A backend needs compatible phoneme, duration, pitch, style and decoder internals for full control. A model that returns only audio cannot expose all these layers.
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
```

The final two checks use installed model weights. The API test runs with temporary data and checks redirects, reading expiry, snapshot conflicts, atomic file output, WAV decoding and multi-phrase PCM delivery.

# MELT Studio guide

[Install MELT](README.md#run-locally) · [Design a voice](#design-a-voice) · [Direct words](#direct-selected-words) · [Read aloud](#read-aloud) · [Speech API](#connect-an-agent) · [Verify](#verify)

![Serona Flow in Studio with the waveform, seven layers and the machine mix control](docs/studio.png)

## Design a voice

### Try one change in 30 seconds

1. Press **Play**. **Serona Flow** starts with Kore's rhythm, a blend of Kore, Onyx and Emma, stepped pitch and a 91% machine mix.
2. In **Vibration**, pull **Machine mix** down. Open **Compare** and switch between **Saved version** and **My version** on the same sentence. Keep the take fixed so only your edit changes.
3. Choose **Save a copy**, give it a name, select **Edit** above the waveform and type a new line. Press Enter. Try a question with a comma.
4. Open **Voices** to hear **Entropy · Relay** and **Viera · Veil** on that same text. Relay has a quick, clipped delivery. Veil connects syllables and leans into pauses. Choose **New design** to start fresh.

[Design a voice with an agent](AGENT-VOICES.md) follows three first attempts from brief to WAV. Try **Pip · Pocket Scout**, **Mira Archive** and **Ironwick Lighthouse** in **Voices**. To compare an agent’s character with its finished performance, [replay the ten lines of June’s voice note](examples/june/README.md).

### Find the sound

Choose **All off** in **Layers** and switch on one layer at a time, in any order. Turning a layer off keeps its settings. Use **Undo** to reverse a change, including switching off the entire stack. **Fine tuning**, expandable sections and the **?** examples expose the detailed controls. **Save preset** stores just the selected layer in this browser.

| Layer | First decision |
| --- | --- |
| Fusion | Changing the rhythm donor keeps the timbre mix. Use the donor alone or blend several voices. |
| Articulation | Set the reading speed, vowel lengths and pauses. |
| Pitch | Choose **Pitch centre → Step** to reveal **Down / up**. Set question endings separately. |
| Motion | Set note spacing, how long to hold a note and how quickly to move. |
| Vibration | Blend in a machine tone. Follow the voice or hold a centre pitch. |
| Stutter | Choose eligible sounds, repeat odds and timing. A split duration includes the gaps between loops. |
| Output | Shape the colour, room and echo. |

The player opens in **Words**. Click to seek or Shift-click a word to try a pronunciation. Drag in the transcript or waveform to loop a fragment. Edges inside a word use the pointer’s relative position within the word. For precise adjustments, drag the handles or focus one and use the arrow keys (25 ms, or 100 ms with Shift). Choose **Clear selection** to return to the previous playback mode.

**Analyze** puts words on the same time scale as the graph. Zoom in to read short labels. The graph also offers pitch traces, markers, the mixer, signal path and spectrogram. Playback speed changes monitoring only. Reading speed changes the voice. **New take** redraws the seeded choices. **Ctrl+Z** undoes a design edit and **Ctrl+Y** or **Ctrl+Shift+Z** redoes it. **Revert** restores the saved design.

### Direct selected words

1. In Studio, open **Serona Flow** and use **Edit** to enter the [line from the film](DESIGN.md#listen-to-serona-flow). Choose **Passage** to loop it.
2. Drag across **tiny pulse** in **Words** or the waveform. Choose **Direct selection → Articulation**. Set **Reading speed** to 70% and choose **Apply**. The loop clears so you can hear the new timing in context.
3. Reopen the underlined words using **Local edits**. Try a pitch ramp or change the machine mix. **Reset layer** clears that layer’s local settings. **Remove edit** clears the entire range. Undo and redo work here too.

The editor expands the selection to the words it touches. Each range has seven layer switches and a subset of frequently used controls. Other settings follow the voice. You can mark several separate ranges. Selecting an overlap reopens the existing range or asks you to choose one. Changes in duration move later words. Repeats and effects can carry past an edge.

**Download a WAV before changing scripts or reloading.** Local directions live in memory for that script and character. The character JSON, saved API voice and other occurrences of the words stay unchanged. This editor is available in Kokoro Studio. Incoming readings, temporary external readings and the optional GLaDOS adapter have a smaller editing surface.

### Direct a stutter

Drag over a syllable in **Words**, choose **Stutter**, then confirm the sound and press **Apply & hear**. Right-click a word to open the same picker. The phonetic buttons show the approximate syllables and their durations on this take. The Stutter layer sets the slice length, loop count, gaps and effects. A long syllable can be cut short by the slice limit.

- **Here only** repeats that occurrence in the current script and voice. It goes into the WAV. It clears on reload or when you replace the text. It stays out of character exports.
- **Every “word”** applies to the same spoken word in future texts when you save the character. Choose the probability per occurrence. A 0% rule keeps that word clear. Remove it under **Stutter → Word rules** to return to automatic selection. Update the local voice to use the rule from the CLI or API. Turning on a muted Stutter layer also enables any automatic settings you had stored.

A local mark wins over a word rule. Both take priority over random candidates, including the rarity filter and the minimum gap. Deliberate marks can be adjacent. Other words keep the normal spacing rules. Looping keeps the same draw. **Shuffle** redraws repeats and **New take** also changes the delivery.

A character JSON can contain up to 32 distinct entries in `synthesis.wordStutters`. For example, `[{"word":"tiny","syllable":1,"chance":35}]` targets the second syllable. Use the lower-case spoken token without outer punctuation, a zero-based syllable index and an integer percentage. A pronunciation that lacks that syllable produces no repeat.

### Keep or share the result

- **Save a copy** creates an independent browser character. Use the pencil to rename it. **Save character** updates that browser copy.
- **Update local voice** writes the displayed ID for future CLI and agent requests. **Ctrl+S** saves to the current target. The old ID `serona` selects `serona-flow` unless you install a separate voice with that ID.
- **Use voice → Download WAV** renders the passage you are auditioning. **Export character** saves character settings as JSON. Local directions, one-off stutters, the shared dictionary and reading text stay out of that file. **Source** is a WAV-only preview. **Import character** opens a draft.
- **Use voice → Connect an app** shows the local endpoint and CLI command. Choose an unused ID and **Use for API** to install a snapshot of the selected character. The included voices already have local IDs. Further edits to your browser copy stay private until you update the snapshot.

For larger experiments, see [agent comparisons and dataset export](VOICE-LAB.md) or [reference fitting, alignment and the optional GLaDOS adapter](REFERENCE.md).

## Read aloud

**Studio** includes *The Window Seat*, an original English story in 15 chapters. Open the chapter menu to jump between passages. The player starts in **Continuous**. Press **Play** to hear the script on repeat, from the last passage back to the first. Open the mode menu to choose **Passage** to loop just this passage or **Once** to stop after it. Studio remembers your choice in this browser. Temporary readings and inbox messages default to reading their text once.

**Edit** creates a trial in the current tab. **Back to script** discards it. To keep the text, open the chapter menu, choose **Edit text**, then **Apply**. Your script stays in this browser.

Choose **Open text** or open [the reader](http://127.0.0.1:8765/?read) to type, paste or open a text file. Use **Ctrl/Command + Enter** to play it once in the selected design. Long lines split into passages. Pause to hold the current position, click a word to seek, or press **■** to stop and rewind. Use **Edit text** to make changes or **Back to script** to leave the temporary reading. WAV export covers the current rendered passage.

### Read chat shorthand and asides

English prose expands common shorthand before phonemization. For example, `btw`, `ngl`, `tbh` and `tbf` become “by the way”, “not gonna lie”, “to be honest” and “to be fair”. See [chat_en.py](chat_en.py) for the vocabulary and lowercase-only forms. Some informal expansions include profanity. A local pronunciation or spelling takes precedence. Inline code, paths, usernames and URLs are excluded from this expansion. Unknown abbreviations follow the normal English front end.

Use **Articulation → Presets → Relay** with `The result is, tbh, surprising.` It varies the final vowel before both commas independently (+24 to +48%) and lowers each detected aside by 2–3 semitones. English detection uses discourse markers and short inserted clauses within a single synthesis passage. It may miss uncommon phrasing. Click a detected aside or vowel to audition it. Try **Veil** for a lighter aside with lengthened boundary vowels (+55 to +85%).

### Articulation templates

Open **Articulation → Presets**. Each button replaces only the articulation layer, including both ends of every range. Fusion, pitch, the take seed and layer switches stay in place.

- **Model** restores neutral timing, phonetic detail and dynamics.
- **Flow** draws out stressed vowels and spaces the sentences.
- **Relay** uses quick, distinct syllables and lower asides. The full Entropy · Relay character uses Lewis rhythm, stepped pitch and occasional tape repeats.
- **Veil** connects syllables and leans into commas. The full Viera · Veil character uses Nova rhythm and questions that rise and settle.

Use **Save preset** to create a named preset in this browser. Each save creates a separate button. These templates stay intact when you save a shared voice.

### Direct vowel holds

In **Articulation**, stressed vowels follow primary and secondary phoneme marks. Set both endpoints to +75 for a fixed 75% stretch. Negative values shorten vowels. Zero on both ends keeps the model duration for the general rule. A nonzero contextual rule takes priority. In **Timing**, a stop includes the following separator. It may contain sound, so listen for unwanted syllables when increasing the percentage.

| Control | What Kokoro changes before decoding |
| --- | --- |
| Vowel selection and Vowel length | A range for stressed, first, last, all or one chosen vowel. Equal endpoints give a fixed amount. |
| Before a comma | The final vowel preceding a comma, semicolon or colon. |
| Number list | The last vowel before a comma in a recognized numeric series. |
| Sentence ending | The last vowel before a full stop, exclamation or question mark. |
| Aside vowels and Aside pitch | Two independent vowel duration draws at the boundaries and one pitch shift inside the aside. |

Percentages scale the planned vowel duration, after speed changes. A 100 ms vowel with a 50% lift lasts 150 ms. The duration grid is 25 ms, so distinct draws can result in the same duration. The narrower context wins. For instance, a number list overrides a comma, which overrides the general vowel setting. A 0–0 context range inherits the broader setting. **New take** redraws these values and also changes other seeded effects. Identical text and seed give repeatable draws.

Older character snapshots retain active fixed offsets for compatibility. Bypassed timing stays neutral. Choose **Articulation → Presets → Model** to return the whole layer to its neutral settings. A contextual vowel hold overrides the old final-vowel stretch. An aside hold also supersedes the old additional aside gap.

### Keep edits while listening

Named character drafts survive closing the tab. Trial text and the active play position are scoped to the tab. The editor keeps working copies for named characters and separate copies for received voice IDs. For the same published voice, new messages reuse the listener's edits regardless of sender. A newly published snapshot takes precedence over a stale draft. Return to the script to resume the editor. **Revert** restores the baseline. Save explicitly if the changes should survive closing the tab.

### Shape a question

In **Pitch → Question tone**, choose all questions, questions with or without a comma, English yes/no questions, or off. The comma must be in the same sentence and synthesis passage. Probability is a repeatable draw per eligible question. **New take** changes the seed. Choose **Rise** for a high ending, **Step** for a two-note change, or **Rise and settle** for an internal peak. **Lift** sets the interval in semitones. **Gesture length** sets the maximum time inside the final voiced word. The gesture cannot add a voiced word to silence.

The base Rise setting uses four semitones over at most 250 ms, with 100% probability. Serona Flow uses one semitone on detected English yes/no questions. Switch Question tone off to keep the old contour. The source and Pitch bypass remain neutral. The following oscillator tracks the gesture at its own pitch. Pitch ceilings still apply. Click a question under the controls to audition it.

### Direct the timing

**Articulation → Timing** owns reading speed and the duration ranges for commas, sentence boundaries, number lists and paragraphs. Each draw scales the predicted duration of the punctuation and any following separator, before Kokoro recomputes pitch and energy. A range of 80–120% maps 250 ms to 200–300 ms. 100–100 keeps the prediction. Each token retains at least one 25 ms step. Small draws can round to the original length. The readout shows planned time. Perceived silence also depends on the last sound and the next onset. The optional legacy output mixer can add extra silence separately.

**Pitch → Approach / Restart** bends up or down across the last or first voiced frames of a clause after pitch quantization. Restart needs a following clause within the take. The following oscillator receives the interval too. Pitch limits still apply.

Click **?** beside a control. Examples use the current design and dictionary. Toggle **Baseline** and **My setting** to isolate that control, switch examples, or try a suggested value without changing the character.

Under **Vibration → Timbre and resonance**, **Vowel tail** is optional. It only acts on an identified high-frequency release after a stretched terminal vowel. A 65% trial sustains the current oscillator for roughly two thirds of the measured periodic vowel core, rounded to 5 ms and bounded by the available tail. The original profile uses 0. Clean decays and final consonants keep their existing rendering.

Hover over a loop marker or its underlined word to see the original sound pair, base probability, rarity adjustment, draw and tape setting. Word eligibility is one minus the product of candidate miss probabilities after the phone filter. Vowel strength and minimum spacing can still exclude a candidate. Rarity adjusts odds, so a probability already at 0 or 100% stays there.

The studio, Inbox and direct speech API group consecutive lines before synthesis. A blank line suggests a break. The reader prefers complete sentences and avoids leaving a tiny final passage. It avoids passages below 100 when possible and aims for about 180 characters with a budget of 280, counting digits more heavily and keeping single tokens intact. Book chapters stay separate. A short standalone request still plays on its own.

Serona Flow uses the model's natural duration on the final stop and keeps the existing sentence timing inside a passage. A custom paragraph range takes priority at paragraph boundaries. **Extra sentence pause** adds time after synthesis only where both channels are quiet between sentences. **Yes / no (EN)** adds a small rise to English questions that start with an auxiliary verb, including after an introductory clause. This is a grammatical heuristic and can include rhetorical questions.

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

Open **Inbox** to see the agent queue. Select **Play** beside a message, expand **Queue** to inspect pending readings, or use × to remove a message. **Back to script** restores the previous design and playback position. The printed URL is a fallback when no studio is open. [Agent instructions](skills/melt-tts/SKILL.md) describe the same workflow.

**Auto-play** plays pending and new readings in order. Use **Senders** to choose **All** or select exact names such as `agy` and `omp`, then press **Connect**. Names are case-insensitive, self-reported labels. A named selection leaves other senders and unlabelled readings available for manual playback. Those items still count toward queue capacity.

**Reconnect on open** remembers your selection and attempts to reacquire audio on the next visit. If your browser blocks playback, click **Auto-play** once. Pause holds the current message. Stop rewinds and disarms auto-play. Skip finishes the current item and advances in live mode. One tab per browser profile and origin can hold the auto-play lock. Manual playback stays available. No microphone is used.

The server keeps up to 16 readings in memory for one hour. Restarting invalidates links. Completed messages leave the queue and can be evicted to make room. When all 16 are pending, the next submission returns an error. Each accepts up to 60,000 UTF-16 code units. Language and model limits still apply per passage. The sender label is self-reported. Local clients can access these readings.

## Connect an agent

A harness can invoke the CLI, send an HTTP request or use the [Python client](examples/speak.py). Start the server first. All three use the same synthesis worker.

```sh
./melt-tts --voices
./melt-tts --voices --json
./melt-tts --voice serona-flow --timing -o voice.wav "Signal received."
python3 examples/speak.py "I can hear you." --voice serona-flow > reply.wav
```

`--voices` (also `--characters` or `--list-voices`) lists installed API snapshots. Browser characters appear here once published. Select a shared voice or open `/?voice=serona-flow`. **Update local voice** updates its sound under the existing ID, preserving the voice’s pronunciation and script options. **Save a copy** keeps a private browser copy. Use **Connect an app** to include new script options or assign another ID. If another tab saved first, save your work under a separate name before reloading.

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

Streaming returns each completed passage. The first audio for long text may take longer. The 490-symbol phoneme limit still applies to each passage after text expansion. A server worker handles one inference at a time.

### Teach a pronunciation

```sh
./melt-tts --suggest technocapital
./melt-tts --try technocapital "techno capital" "A technocapital singularity." > trial.wav
# After the listener approves the reading
./melt-tts --learn technocapital "techno capital"
./melt-tts --lexicon
./melt-tts --forget technocapital
```

Shift-click a word and choose **Spelling** or **IPA · Kokoro**. The phonetic field accepts Kokoro symbols and common IPA sequences such as /aɪ/, /oʊ/ and /tʃ/. The trial shows the converted phones. Only **Save to dictionary** writes to the shared dictionary. A draft survives closing the editor in the same page. A hyphenated term is an exact whole word. Ordinary hyphens, Unicode hyphens and non-breaking hyphens match. Spaced, joined and inflected forms stay independent.

An agent can send `{"action":"preview","term":"techno-capital","format":"phonetic","spelling":"/tˈɛknoʊ kˈæpɪtəl/"}` to `POST /v1/pronunciations`. Use the same fields with `action` set to `save` and the current dictionary revision to persist a confirmed trial.

A preview leaves the dictionary alone. Saved spellings are shared by the editor and speech endpoint. A character's explicit local overrides take precedence.

### Runtime and scope

The launcher creates `.venv-melt-cpu` or `.venv-melt-auto` under the checkout. It leaves an existing `.venv` alone. If a download fails, check free space and the connection, then run the same command again. For an existing configured Python environment use `python server.py`. The CUDA launcher checks the driver. The worker can fall back to CPU when GPU memory runs low.

If you changed the port, set the full endpoint on the CLI too.

```sh
./melt-tts --url http://127.0.0.1:8877/v1/audio/speech --voice serona-flow -o reply.wav "I can hear you."
```

- The server binds to loopback. It trusts local clients and has no authentication. Keep it private. On a different machine use an SSH tunnel, or run the standard-library HTTP server on the client with a remote inference worker.
- `MELT_PORT` defaults to 8765. `MELT_DATA_DIR` defaults to `~/.local/share/melt`. `MELT_MODEL_DIR` defaults to `~/.local/share/melt-kokoro/en`. `MELT_LEXICON` can override the pronunciation file.
- `MELT_WORKER` optionally specifies a fixed command such as `ssh -T gpu-host /opt/melt/.venv/bin/python /opt/melt/worker.py`. Use matching code on both hosts. Keep stdout free for the binary protocol.
- The base engine is English Kokoro-82M. The optional [GLaDOS adapter](REFERENCE.md) has a smaller control set. A backend needs compatible phoneme, duration, pitch, style and decoder internals for full control. A model that returns only audio cannot expose all these layers.
- Model and voice sources are in [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Review upstream terms for any distribution. This repo carries no grant of rights for external texts or weights.

## Verify

```sh
source .venv-melt-cpu/bin/activate
node test-repeat.cjs
node test-passages.cjs
python test-service.py
python test-release.py
python test-questions.py
python test-chat.py
python test-articulation.py
python test-ceiling.py
python test-api.py
python test-303.py
python test-voice-lab.py
```

The API and pitch ceiling checks use installed model weights. The API test runs with temporary data and checks redirects, reading expiry, snapshot conflicts, atomic file output, WAV decoding and multi-phrase PCM delivery.

The browser tests need Playwright and Firefox. Run them with fresh browser profiles against a disposable instance. The workspace test submits a reading, exercises the saved design comparison, downloads a WAV and imports a character into a second browser context.

```sh
# Terminal 1
MELT_DATA_DIR="$(mktemp -d)" MELT_PORT=18765 ./melt
# Terminal 2, with Playwright installed
export MELT_STUDIO_URL=http://127.0.0.1:18765
python test-studio.py
python test-workspace.py
python test-direction.py
```

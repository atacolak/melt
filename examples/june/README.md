# June’s voice note

Tomorrow June boards the first civilian ship to a city beyond Earth. Tonight she’s recording a message in the kitchen. Her sister is asleep in the next room.

**Turn on sound** to hear her note.

https://github.com/user-attachments/assets/9b0a4415-e05a-4ef1-be07-eeb4022afef0

**39.69 seconds** · [Original WAV](https://github.com/atacolak/melt/releases/download/v31.3/June.wav) · [Transcript](june.txt) · [Brief](brief.txt) · [Character JSON](https://github.com/atacolak/melt/releases/download/v31.3/june.json) · [Session log](SESSION.md)

We gave a fresh agent the [brief](brief.txt) and terminal access to a clean MELT checkout. It could read the docs and presets. It had no reference audio, control values or coaching. It wrote the words, designed the voice, rendered alternate takes and edited the note.

## What to listen for

| Time | What June does | What the agent changed |
| --- | --- | --- |
| 0:00 | “Hey, Bug.” There’s room after the nickname. | Auditioned three rhythm voices with one timbre blend. The agent said Nova rushed the greeting. It kept Bella. |
| 0:09 | The welding bots want to help build a swing. | Raised reading speed from 91% to 95% and added a two-semitone rise across the line. |
| 0:13 | “You could kick the Earth!” | Slowed the next line to 85%. The question and the punchline get different timing. |
| 0:21 | “By the time I come home, you’ll be…” | Stretched the pauses, lowered the ending and left 1.41 seconds of silence after the trimmed take. |
| 0:37 | “Let go first.” | Set speed to 76% and machine mix to 42%. A comma in the synthesis input makes the catch in her delivery. |

## One character, two readings

https://github.com/user-attachments/assets/fc40887a-bf70-4213-9852-8e424d89a19a

[Download this comparison](https://github.com/atacolak/melt/releases/download/v31.3/june-performance.mp4). Both takes use the exact sixth line in [score.json](score.json). These are the raw renders with their original lead-in and tail. The final note above also uses trimming, gain ramps and a gap between lines.

| Setting | Saved voice | Sixth line |
| --- | ---: | ---: |
| Reading speed | 91% | 79% |
| Comma duration | 119–135% | 200–240% |
| Breath | 31 | 60 |
| Pitch ramp | 0 | −2 semitones |
| Level ramp | 0 | −7 dB |
| Machine mix | 33% | 38% |
| Untrimmed duration | 3.75 s | 5.10 s |

The agent also lengthened vowels before commas and at the end. Several changes contribute to the difference. To test any one of them, copy [june.json](june.json) and [vary a single setting](../../AGENT-VOICES.md#render-a-character-from-json).

## Reuse June

Import [june.json](june.json) in **Studio → Voices → Import JSON**. Bella supplies the rhythm. The timbre blends 48% Bella, 37% Heart and 15% Nova. Try a new sentence the agent never saw during the trial.

> Keep the blue cup, okay? I was going to take it with me, but I like knowing it’ll be there.

Today you can [direct selected words](../../GUIDE.md#direct-selected-words) for a single performance. This trial predates the selection editor. The agent assembled the performance in Python outside Studio. Its [score](score.json) is input to the replay script. Studio imports the character JSON and keeps local edits in the current session.

## Reproduce the performance

Follow the [Linux setup](../../README.md#run-locally). Run from the repository root with a new output directory.

```sh
./melt --setup
.venv-melt-cpu/bin/python examples/june/replay.py . ../june-listening
```

1. **plain.wav** joins ten profile-only takes, including their original silence.
2. **profile.wav** adds the trims, gain ramps, pauses and peak normalization.
3. **directed.wav** uses the same editing rules plus the line-specific voice changes. Lines 1, 2 and 5 keep the base synthesis settings. For the isolated comparison play `profile-05.wav` and `directed-05.wav`.

The original run reproduced the master byte for byte. In a later CPU check the output had the same 952,596 samples at 24 kHz. The largest difference was two units of 16-bit PCM. The script prints a hash comparison so you can distinguish a bit-exact result from a close reproduction.

[Follow the decisions and inspect the mistakes](SESSION.md) · [Download the full trace with intermediate audio](https://github.com/atacolak/melt/releases/download/v31.3/MELT-June-Trace.zip)

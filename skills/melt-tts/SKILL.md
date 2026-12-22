---
name: melt-tts
description: Read text aloud in MELT with Serona on the user's local desktop. Use for "sesli oku", "okut", "seslendir", "dinlet", TTS, or a controllable speech player.
---

For listening, hand the requested text to the local browser player. Use the installed command or ./melt-tts from a source checkout. MELT shows each submission in the open studio. It can speak immediately if the listener enabled Auto-play in Inbox.

```sh
./melt-tts --web --sender omp --voice serona-flow "Signal received."
```

For an article or answer, pipe the actual plain text on stdin or use file redirection. Pass generated text as data and never evaluate it as shell code. Keep each reading within 60,000 characters. Replace `omp` with the actual actor's short name when available. The sender is a display label. The voice ID chooses the language. Serona Flow is the default English voice. Omit --voice to follow the studio default. List installed IDs with `./melt-tts --voices` or `--voices --json`. Browser-only characters need to be published in Use voice → Connect an app first.

Send related sentences together. Short lines are grouped automatically. A blank line suggests a paragraph break. End questions with a question mark so the selected voice can apply its question contour. Preserve apostrophes. Keep your sender name stable across readings so the listener can subscribe to that name. The listener chooses which senders play automatically.

Submit once. The URL is a fallback. When the studio is open, leave the player in that tab and skip the link unless requested. Do not open a tab yourself. Successful submission means queued. The user controls playback and can pause, stop or skip. Do not claim the user heard it. If the queue is full, report that once and avoid retry loops. Use the web path for listening unless the user requests direct playback or a file.

For a short WAV on the synthesis host, run `./melt-tts --voice serona-flow -o speech.wav "Signal received."` there. The first render after idle can take several seconds. Check the exit code and WAV frames. Shell redirection only writes bytes and can leave an empty file after interruption.

For an original character, see AGENT-VOICES.md in the source checkout. Use GUIDE.md for syllable placement and word rules. For reference fitting, use REFERENCE.md. Read /library.json for current snapshots and revisions. Test changes under a new voice ID. Compare the same sentence, then use a new sentence without a timing reference. Keep intelligibility, voice similarity and listening decisions separate. Never report a proxy score as a listening result. The optional listen_pair.py transfers audio to an explicitly chosen provider. Check authorization first.

For a requested local character search or training-data export, follow VOICE-LAB.md in the source checkout. Use voice_lab.py compare with development examples, keep blind lines separate and retain every candidate outside the installed voice directory. Use voice_lab.py corpus for an English Kokoro profile. It bypasses Stutter and Output by default. Add --wet for listening with the saved effects. Do not claim to have heard a recording when you only inspected scores. Keep training separate from rendering.

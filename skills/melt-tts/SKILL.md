---
name: melt-tts
description: Read text aloud in MELT with Serona on the user's local desktop. Use for "sesli oku", "okut", "seslendir", "dinlet", TTS, or a controllable speech player.
---

For listening, hand the requested text to the local browser player. Use the installed command or ./melt-tts from a source checkout. MELT shows each submission in the open studio. It can speak immediately if the listener opted into Live listening.

```sh
~/.local/bin/melt-tts --web --sender omp --voice serona-flow "Signal received."
```

For an article or answer, pipe the actual plain text on stdin or use file redirection. Pass generated text as data and never evaluate it as shell code. Keep each reading within 60,000 characters. Replace `omp` with the actual actor's short name when available. The sender is a display label. The voice ID chooses the language. Serona Flow is the default English voice. Omit --voice to follow the studio default. List installed IDs with `~/.local/bin/melt-tts --voices` or `--voices --json`. Browser-only characters need to be published in Studio → API first.

For intentional phrasing, keep related sentences on one line and put a new paragraph on a new line. The web studio can split lines above 170 UTF-16 units. End questions with a question mark so the selected voice can apply its question contour. Preserve apostrophes. Keep your sender name stable across readings so the listener can subscribe to that name. The listener chooses which senders play automatically.

Submit once. The URL is a fallback. When the studio is open, leave the player in that tab and skip the link unless requested. Do not open a tab yourself. Successful submission means queued. The user controls playback and can pause, stop or skip. Do not claim the user heard it. If the queue is full, report that once and avoid retry loops. Use the web path for listening unless the user requests direct playback or a file.

For a short WAV on the synthesis host, run `~/.local/bin/melt-tts --voice serona-flow -o speech.wav "Signal received."` there. The first render after idle can take several seconds. Check the exit code and WAV frames. Shell redirection only writes bytes and can leave an empty file after interruption.

For voice design, use REFERENCE.md from the source checkout. Read /library.json for current snapshots and revisions. Test changes under a new voice ID. Compare the same sentence, then use a new sentence without a timing reference. Keep intelligibility, voice similarity and listening decisions separate. Never report a proxy score as a listening result. The optional listen_pair.py transfers audio to an explicitly chosen provider. Check authorization first.

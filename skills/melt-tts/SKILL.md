---
name: melt-tts
description: Read text aloud in MELT with Serona on the user's local desktop. Use for "sesli oku", "okut", "seslendir", "dinlet", TTS, or a controllable speech player.
---

For listening, hand the requested text to the local browser player. The installed command works on the laptop and via its workstation relay. Both return the laptop's loopback URL.

```sh
~/.local/bin/melt-tts --web --voice serona "Signal received."
```

For an article or answer, pipe the actual plain text on stdin or use file redirection. Pass generated text as data and never evaluate it as shell code. Keep each reading under 60,001 characters. The voice ID chooses the language. Serona reads English. Inspect published IDs at the studio's GET /v1/voices if a different voice is requested.

Return the printed URL as a clickable link. It opens the prepared text in MELT on the laptop, ready for Play, Pause, Stop and seeking. The latest reading also appears in an open studio. Do not claim the user heard it. The link expires after one hour, a server restart or 16 newer readings. Use the web path for listening unless the user requests direct playback or a file.

For a short WAV on the laptop, run `~/.local/bin/melt-tts --voice serona -o speech.wav "Signal received."` there. The first render after idle can take several seconds. Check the exit code and WAV frames. Shell redirection only writes bytes and can leave an empty file after interruption.

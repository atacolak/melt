# How an agent made June

[Play the note](README.md) · [Read the original brief](brief.txt) · [Inspect the score](score.json) · [Download the session archive, 20 MB](https://github.com/atacolak/melt/releases/download/v31.3/MELT-June-Trace.zip)

The brief named the listener, the relationship and a thought June couldn’t finish. It left the script and sound open. The agent invented a swing hanging from the city, then had the welding bots ask how tall her sister was. The pencil marks on the kitchen door gave June a reason to stop mid-sentence.

## The first eleven minutes

One agent had a disposable Debian 13 container, four logical CPUs, 8 GiB of memory, Python 3.12.14 and network access. The team supplied a clean pre-release source snapshot (build `041189e`). The model cache was empty. This tested one agent’s path through setup and design. Cloning and a first-time human visit were outside the trial.

Times start at the first command. The numbers in the last column refer to `sequence` in `run/terminal.jsonl` inside the archive.

| Time | Decision | Calls |
| --- | --- | --- |
| 0:00 | Read the README, the agent guide, Voice Lab and the launcher. Checked available system packages. | 1–3 |
| 0:13 | Started system and Python installs in parallel. Read the controls and checked how the text turns into sound. | 4–13 |
| 1:47 | Built a neutral profile. Held the blend at 42% Heart, 38% Bella and 20% Nova. Tried each of those voices as rhythm donor on the same two lines. | 14, 33–39 |
| 4:05 | The first WAV appeared. The agent requested clips as they became available. | 32–39 |
| 4:34 | Compared new blends and wrote a first cut. Tried changing rhythm while preserving the blend, then changed the dialogue. | 40–64 |
| 7:01 | Split the performance into line-level decisions. Tried alternative wording, breath, pitch endings and pauses. | 81–105 |
| 8:57 | Saved candidate D as June. Rendered three unchanged lines in a fresh process and tested a new sentence. | 106–125 |
| 9:53 | Assembled draft Y. The sixth line still started “And I was thinking…” | 126–130 |
| 10:23 | Returned to the shorter “And I thought…” take. Replaced “No shoes, I know you” with two sentences. Adjusted three gaps and two gain ramps. | 131–135 |
| 11:27 | Finished the independent replay check after correcting a missing-key error. | 136–138 |

## Three things worth stealing

**Choose the rhythm before the blend.** The agent reported that Bella left a small breath after “Hey, Bug.” Nova rushed it. The first comparison held timbre fixed. The winning blend came later. Listen to `tries/Bella0.wav` beside `tries/Nova0.wav` in the archive.

**Decide what belongs to the character.** The agent’s assessment was that the static profile sounded too certain on “by the time I come home.” It changed seven of ten lines while keeping the character reusable. Compare `checks/profile-06-raw.wav` and `tries/V0.wav`. The same words let you hear the change in delivery.

**Keep a sentence out of the audition.** A fresh process rendered the unchanged lines with `voice_lab.py corpus … --wet` and matched them byte for byte on the original setup. A new line about a fan tested something else. Would June still sound like herself? The team also held back two prompts before the first render. Compare `checks/june-1.wav` and `checks/pip-1.wav`, then try the second pair.

## Where the agent got stuck

- **Setup.** The first probes found no `AGENTS.md` and no Node.js. The current [quick start](../../README.md#run-locally) lists the dependencies together.
- **Effects.** Finding the processed render took work. [This command](../../AGENT-VOICES.md#render-a-character-from-json) keeps the saved Stutter and Output settings. The corpus default bypasses them.
- **Timing.** Call 44 tried to read `A4.wav` before the renderer had written it. Waiting for the render to complete fixed that.
- **Verification.** Call 136 exited with status zero, yet stderr showed a Python `KeyError`. The saved voice could omit `pitchEnd`. The agent fixed the comparison and checked the actual resulting audio. A process exit code alone would have missed the failure.

## Inspect the record

Unzip [MELT-June-Trace.zip](https://github.com/atacolak/melt/releases/download/v31.3/MELT-June-Trace.zip). Open `June/index.html` locally to hear the takes and explore the run. To check file integrity from the extracted folder, run `python3 verify.py` inside `June`.

- `run/terminal.jsonl` preserves all 138 commands, times, results, stdout and stderr. Binary transfers point to the exact file ranges. The early scripts refer to the disposable machine. Use [replay.py](replay.py) on a new checkout.
- `run/messages.jsonl` holds the five progress reports and the final handoff. The terminal returned 82 successful transfers from 73 distinct WAV paths, including chunks and retries. These establish file access. The agent’s reports are the evidence for what it heard.
- `run/summary.json` records timings and the original build ID. `run/manifest.sha256` identifies the source files. The 64 tracked files were unchanged at the end of the trial. The listening page, independent checks and portable replay were added after the run.

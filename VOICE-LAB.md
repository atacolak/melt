# From a character to a dataset

Examples use the CPU installation from [Run locally](README.md#run-locally). For CUDA, substitute `.venv-melt-auto` for `.venv-melt-cpu`.

Use a local English Kokoro profile as the single source of settings. Nothing here publishes voices, trains a model automatically or sends audio to an external judge. Keep recordings, datasets and checkpoints out of the source tree.

## Render a corpus

Try the [English sample script](examples/serona-prompts.txt) or supply your own. It contains the 1,429 lines used for the Serona B experiment. The first 350 were used for the shorter run. Duration varies with voice and timing settings. The script includes historical material and is intended for synthesis testing. It mixes original prompts with public-domain [LJ Speech](https://keithito.com/LJ-Speech-Dataset/) transcripts from this [file list](https://github.com/NVIDIA/tacotron2/blob/master/filelists/ljs_audio_text_train_filelist.txt). Those public-domain texts remain public domain.

Use one short utterance per line, written as it should sound. Spell out numbers, symbols and abbreviations. Balance questions, commands, narration, lists, quiet endings and uncommon sound combinations. Reserve separate prompts for listening and keep those out of the training file.

~~~sh
.venv-melt-cpu/bin/python voice_lab.py corpus voices/serona-flow.json examples/serona-prompts.txt ../takes
~~~

The output folder must be new. The command writes mono 24 kHz PCM under `wav/`, a resolved profile, a JSON manifest with durations and SHA-256, and UTF-8 `metadata.csv` containing `relative/path.wav|text`. Paths start in the output directory. Use the audio rate and text conventions required by the trainer. This is a neutral export. The trainer and base weights are separate.

Studio's Stutter and Output layers are bypassed. Fusion, pitch, motion, articulation and vibration keep their saved settings. For listening with every saved effect use `--wet`. Add `--minutes 30` to stop early. The duration target ends on a complete line. Repeated prompts are skipped. With too few lines the command returns a failure and preserves the shorter corpus. Review each transcript and listen for misreadings and repeats before fitting a voice. The level check cannot establish pronunciation or alignment.

For a controlled experiment, shuffle a balanced script once, render one large pool, then take the shortest prefix reaching thirty minutes. Train separate models from the same checkpoint with identical settings. Compare on entirely new lines. Retain a rendering of the original profile as well as a rendering with the two layers bypassed.

## Reference matching with your agent

Start with recordings and scripts you may use. Create a development JSON file beside the WAVs. Reserve different utterances for blind listening.

~~~json
[
  {"file":"first.wav","text":"Did the signal reach the station?"},
  {"file":"second.wav","text":"The last train will leave after midnight."}
]
~~~

~~~sh
.venv-melt-cpu/bin/python voice_lab.py compare dev.json ../round-01 voices/serona-flow.json voices/entropy-relay.json
~~~

Each round renders all candidates on the same lines. It saves numbered candidate profiles, reference and candidate WAVs, and per-line scores. A duration ratio near one means similar pacing. Lower spectral error means closer average frequency balance. Lower alignment cost means closer timing and acoustic patterns. A null cost flags a duration mismatch outside the aligner's range. These are diagnostics. They do not measure speaker identity or replace listening.

Give your agent this task with your actual file paths.

> Keep the first profile as the baseline and use a fresh folder for each round. Read the control ranges in web/shared.js and anatomy.py. Use voice_lab.py compare on development lines only. Find a specific audible mismatch, create a candidate JSON that changes one related group of settings and compare again. Reuse the best candidate only when it wins across multiple lines without a pronunciation regression. Keep the previous round if the evidence is mixed. Report every change and counterexample. Stop after three rounds or two rounds without improvement. Never publish profiles automatically. At the end, render unseen prompts once and prepare a randomized listening test. Say whether audio or only measurements were evaluated.

For learned predictor vectors and same-line timing, use [fit_rhythm.py and the optional listening test](REFERENCE.md). Use different references for fitting and development. Never send private audio to an online model without the owner's approval.

## Sharing

MELT code and original materials are covered by [MIT](LICENSE). Upstream models, datasets, scripts and voices keep their own terms. Record the base model revision, data sources and permissions before sharing an export. The example character installer is optional. It downloads third-party assets on request. No character checkpoint is included in this repository.

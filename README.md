# <img src="web/melt.svg" width="48" alt="" align="center"> MELT

**Design synthetic voices without training a model.** Press play and unmute to hear Serona Flow and Pip.

https://github.com/user-attachments/assets/5fcd7663-d488-431b-8c7a-23173b6970c4

[Download the demo · 1:30](https://github.com/atacolak/melt/releases/download/v31.3/MELT-Serona-Pip.mp4) · [English captions](docs/MELT-Serona-Pip.en.srt) · [Türkçe](docs/MELT-Serona-Pip.tr.srt) · [Layer walkthrough · 2:53](DESIGN.md#listen-to-serona-flow)

MELT runs English Kokoro locally. Pick one voice for rhythm, blend others for tone, then shape individual words. At **0:30**, hear Serona glide between notes and snap to steps. At **1:00**, [Pip](AGENT-VOICES.md#pip--pocket-scout) moves a stutter from *ti* to *ny* in “tiny”.

[Run locally](#run-locally) · [Design with an agent](#design-with-an-agent) · [Studio guide](GUIDE.md) · [Speech API](GUIDE.md#connect-an-agent) · [How it works](DESIGN.md) · [Releases](https://github.com/atacolak/melt/releases)

## Run locally

You’ll need **Linux**, [uv](https://docs.astral.sh/uv/getting-started/installation/), **Node.js 18+**, **eSpeak NG** and **Python 3**. CPU is the default. No API key is required.

<details>
<summary>Install the prerequisites on Ubuntu 24.04 or Debian 13</summary>

```sh
sudo apt-get update
sudo apt-get install -y git nodejs espeak-ng python3 pipx
pipx install uv
export PATH="$HOME/.local/bin:$PATH"
node --version
```

If uv is already on your PATH, skip `pipx install uv` and the `export` line. FFmpeg is optional for MP3.

</details>

```sh
git clone https://github.com/atacolak/melt.git
cd melt
./melt
```

Open **[127.0.0.1:8765](http://127.0.0.1:8765/)** in Firefox or Chromium. On first launch, uv sets up Python 3.12 and the dependencies. MELT downloads and verifies [Kokoro and 14 voice packs](model.sha256) (about 320 MB). The first sentence loads the model. Later runs work offline.

- **No Git?** [Download the source ZIP](https://github.com/atacolak/melt/archive/refs/heads/main.zip), extract it, open that folder in a terminal and run `chmod +x melt melt-tts` followed by `./melt`.
- **NVIDIA GPU?** Run `./melt --cuda` for a separate CUDA installation. Use `./melt --setup` to prepare the CPU installation without starting Studio.
- **Port busy?** Run `MELT_PORT=8877 ./melt` and open [port 8877](http://127.0.0.1:8877/). Keep the server private. It trusts local clients.

## Make your first voice

1. Press **Play** in Serona Flow. In **Vibration**, turn **Machine mix** down from 91%. Use **Compare** to switch between the saved voice and your edit on the same sentence.
2. Open **Voices** and try Pip, Mira or Ironwick. Choose **Save a copy** before exploring. In **Fusion**, change who supplies the rhythm while keeping the blend of voices fixed.
3. Drag across a few words in **Words**. Choose **Direct selection → Articulation**, change **Reading speed** and press **Apply**. Listen to the sentence again.

**Export character** saves a reusable JSON file. **Download WAV** keeps this performance, including [local directions](GUIDE.md#direct-selected-words). Save the WAV before switching scripts or reloading.

## Design with an agent

We gave a fresh agent [a scene](examples/june/brief.txt) and a clean checkout. June leaves Earth tomorrow. Her little sister is asleep in the next room. June is recording a voice note and there’s one thing she can’t bring herself to say.

> And I thought, by the time I come home, you’ll be…

https://github.com/user-attachments/assets/fc40887a-bf70-4213-9852-8e424d89a19a

**[Same words, two readings · 10 seconds](https://github.com/atacolak/melt/releases/download/v31.3/june-performance.mp4)** The agent picked Bella’s rhythm for the breath after “Hey, Bug.” It kept that voice but slowed this line, softened the ending and left the thought unfinished. In the final cut, there’s a 1.41-second gap before June changes the subject.

[Hear the full note](examples/june/README.md) · [Get June’s character](https://github.com/atacolak/melt/releases/download/v31.3/june.json) · [See the ten decisions](examples/june/score.json) · [Follow the session](examples/june/SESSION.md)

**Try it with your own agent.** Give it the checkout, a listener and a moment where the voice has to change. Here’s a brief you can copy.

> Design an original English voice in MELT. You’re the last station clock. After a century of empty platforms you recognize one passenger. Keep the announcement formal until you say their name. Give me the character JSON, a WAV of the announcement and a second WAV on a fresh line. Tell me which takes you heard and why you dropped one. If you can’t listen, give me the comparison files.

[How the agents made Pip, Mira and Ironwick](AGENT-VOICES.md) · [Render a character from JSON](AGENT-VOICES.md#render-a-character-from-json) · [Compare takes and export a dataset](VOICE-LAB.md)

## Connect an agent

With Studio running, open a second terminal in the MELT folder. Send a line to Studio’s Inbox or save speech directly.

```sh
./melt-tts --voices
./melt-tts --web --sender scout --voice pip "The receiver is awake."
./melt-tts --voice serona-flow -o signal.wav "Signal received."
```

For apps, use `POST /v1/audio/speech` with model `melt` and voice `serona-flow`. To use your own design, choose **Use voice → Connect an app** and give it a local ID.

[CLI, HTTP and streaming PCM](GUIDE.md#connect-an-agent) · [Python example](examples/speak.py) · [Agent instructions](skills/melt-tts/SKILL.md) · [Read a book](GUIDE.md#read-aloud) · [Run the tests](GUIDE.md#verify)

## License and assets

[MELT is MIT licensed](LICENSE). [Kokoro and its voice packs](https://huggingface.co/hexgrad/Kokoro-82M), the [English language pipeline](https://github.com/explosion/spacy-models), [optional models](REFERENCE.md#optional-english-glados-engine) and [corpus texts](VOICE-LAB.md#render-a-corpus) have their own terms. The source download excludes model weights and personal data.

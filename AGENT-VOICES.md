# Designing a voice with an agent

Give your agent a scene, a listener and one thing that should be audible. Let it decide how the character speaks. A good test line contains a moment where the voice has to make a choice.

> Design an original English voice in MELT. You are the last station clock. You have just seen a familiar passenger after a century of empty platforms. Keep the announcement formal until you say their name. Let me hear where the formality cracks. Return the character JSON, a WAV of the announcement, and a second WAV on a line the character did not rehearse. Tell me which recordings you listened to and which choice you discarded.

Use a separate browser profile or a new character. Leave existing characters and the shared pronunciation dictionary alone. For an independent first attempt, give the agent only the brief and the Studio address. Reading the examples below first will influence its choices.

## Render a character from JSON

An agent with terminal access can work without a browser. Run this in the checkout with the [Linux prerequisites](README.md#run-locally). A running server is optional here. Use `.venv-melt-auto` after `./melt --cuda --setup` if you want that environment.

```sh
./melt --setup
out="$(mktemp -d)"
printf '%s\n' "Hey, Bug. Still awake?" "Did you leave the light on for me?" > "$out/lines.txt"
.venv-melt-cpu/bin/python voice_lab.py corpus examples/june/june.json "$out/lines.txt" "$out/takes" --wet
printf 'Listen in %s\n' "$out/takes/wav"
```

Use **`--wet` for a listening pass**. The default corpus path bypasses Stutter and Output. This command writes `00000.wav` and `00001.wav`, the exact profile and a manifest. Wait for the command to finish before reading the files. The output directory must be new.

1. Copy [June](examples/june/june.json) or [a bundled design](voices) to a new file. Change one setting, for example `synthesis.rate` from 91 to 79 in June. Keep the seed, text and other settings fixed.
2. Run the same corpus command with the new profile and `"$out/slower"`. Compare the first sentence in each folder. Then test your choice on the second sentence.
3. Keep the setting in the character only if it still works in the second sentence. Otherwise keep the original JSON and [direct just those words](GUIDE.md#direct-selected-words). For a complete scripted performance, see [June’s score and replay](examples/june/README.md).

For a running Studio or app, [the CLI](GUIDE.md#connect-an-agent) takes a local voice ID. The corpus command above takes a file path.

## Three first attempts

Three agents used separate browser sessions without a parameter recipe. They wrote their lines, exported WAVs and listened to the files. Each checked the character in a clean session with the same line. These are agent trials, not a user study. The briefs below are reconstructed from session notes and the listening sheet. The lines are the ones they used.

### Pip · Pocket Scout

[Open Pip](http://127.0.0.1:8765/?voice=pip&part=0) · [Character JSON](voices/pip.json)

> A bright little exploration robot with more curiosity than caution. Let a sound catch when it gets excited. Let questions curl upwards.

**Line**

> Base! It's Pip! I found a tiny door on the moon! Did it just knock back? May I peek inside?

The agent chose Heart for both rhythm and timbre, set reading speed to 96% and mixed in 87% machine voice. Its first two repeats were only 38 ms each. The time budget was split between them and included the gaps. Switching to **Per repeat** gave two distinct 104 ms catches in the selected take. The agent also heard the pitch fall on “Can I open it?” and tried a longer ending. Test the original short ending too. Rewriting a line can hide a problem that will recur in a new passage.

The original hit on “tiny” came from shuffling candidates until the pattern worked. The bundled Pip keeps pattern 9 and a 102–110 ms slice range. It has no special rule for “tiny”. A later edit raised **Pitch → Auto centre** from 0% to 15%. To inspect the original design, make a copy and set that control back to 0%. The short-question handling also changed after the trial.

**Try it now.** Enter “A tiny door. Another tiny door! Time to explore.” In Words, right-click the first “tiny” and choose /ni/ with **Here only**. Play it again with /taɪ/ and **Every “tiny”** at 100%. Drop the probability to 0% and listen to “Time”. Other words still use the character's automatic settings.

### Mira Archive

[Open Mira](http://127.0.0.1:8765/?voice=mira&part=0) · [Character JSON](voices/mira.json)

> A quiet archive remembers humanity. Thousands of years later she still speaks to one person, close to the microphone. Let a second voice be just barely audible beneath her.

**Line**

> Nine thousand years since the last of you. I still play this one back. A woman sets out two cups. Then she remembers. And puts one away.

The agent heard too little doubling at 19% machine mix. At 67% the second voice stood out too clearly. It tried Emma, then kept Bella's rhythm with 71% Bella and 29% Heart for timbre. The seventh take used 52% machine mix, a 28 ms lag, a −3 semitone offset and a 50 ms hold. Chorus was 13%, brightness −15%, room and echo zero, stutter off. Speed was 78% with 132–136% sentence pauses.

Listen to the silence around “Then she remembers.” Reduce the pause while keeping the timbre fixed. Does the change of mind still come through?

### Ironwick Lighthouse

[Open Ironwick](http://127.0.0.1:8765/?voice=ironwick&part=0) · [Character JSON](voices/ironwick.json)

> A patient, low mechanical voice keeping watch at a lighthouse. It has to carry across open water. Give the metal a little weight and let the final reflection fade.

**Line**

> Ships in the dark, keep my light to port. The rocks end here. I’ll watch till dawn.

The agent kept Onyx for rhythm and timbre. The first reading lasted about five seconds. It slowed reading speed to 78%, doubled comma pauses and set sentence pauses to 250%. It tested a moving oscillator with a wider range. The limit warning disappeared, but the metallic resonance weakened. It chose **Vibration → Single centre** at 110 Hz with a 57% machine mix. The 110 Hz setting controls the oscillator. The pitch centre is separate. Metallic modulation is 24%, room 12%, echo 5% with a 315 ms delay.

Check the consonants in “rocks end here” and how long you can hear the room after “dawn”. No sea or wind recording was mixed in.

## Direct a performance

In a separate [first run with June](examples/june/README.md), the agent received a scene and a fresh source snapshot. It made a reusable character, then changed seven of ten lines. It gave the third line a pitch lift and slowed the fourth. Its final edit also trimmed silence, drew volume ramps and inserted pauses. The included replay separates these decisions so you can hear the same lines with and without the voice changes.

The [session log](examples/june/SESSION.md) follows the install, the rejected takes and the failed commands. [Replay the note](examples/june/README.md) to compare the character alone, the edit and the performed version.

## Check what transfers

1. Give every character the same fresh line. We used “Someone left a light on by the water. Do you think they're coming back?”
2. Ask the agent to listen to exported WAVs. If it cannot receive audio, ask it to identify that limitation and give you the files. Pitch traces can show a rise, but they cannot decide whether a question sounds curious.
3. Change one setting at a time and keep the take fixed. Rhythm donor and timbre mix are independent. Changing **Playback** changes monitoring speed. Changing **Reading speed** changes the character.
4. Export the WAV and character from the same comparison side. Import the JSON in a clean session, enter the exact text and render again. Each original trial reproduced its chosen WAV byte for byte on the same build. Different versions, dictionaries and devices can change the output. A **Here only** mark travels in the audio alone.
5. Save a deliberate character habit as a [word rule](GUIDE.md#direct-a-stutter). For automated comparisons with held-out lines, see [Voice Lab](VOICE-LAB.md).

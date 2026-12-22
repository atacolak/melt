"""Reproduce June's voice note using a checked-out copy of MELT. See README.md."""
from pathlib import Path
import argparse, os, copy, json, hashlib, sys
import numpy as np
import soundfile as sf

s=24000
def timed(path):
    x,sr=sf.read(path)
    assert sr==s
    indices=np.flatnonzero(abs(x)>.0018)
    start=max(0,indices[0]-int(.035*s))
    end=min(len(x),indices[-1]+int(.045*s))
    print(path.stem,'original, trims, peak', np.round([len(x)/s,start/s,(len(x)-end)/s,abs(x).max()],3))
    x=x[start:end].copy()
    x[:120]*=np.linspace(0,1,120)
    x[-240:]*=np.linspace(1,0,240)
    return x
def master(files,where,pauses,gains):
    track=[np.zeros(round(s*.19))]
    for i,file in enumerate(files):
        x=timed(file)
        print('start',round(sum(map(len,track))/s,3))
        a,b=gains[i]
        x*=10**(np.linspace(a,b,len(x))/20)
        track.extend([x,np.zeros(round(pauses[i]*s))])
    x=np.concatenate(track)
    x*=10**(-2/20)/np.max(np.abs(x))
    print('length',round(len(x)/s,2),'rms',round(20*np.log10(np.std(x)),2))
    sf.write(where,x,s,subtype='PCM_16')

def main():
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path, help="Path to MELT checkout")
    parser.add_argument("output", type=Path, help="New directory for the rendered clips and masters")
    args = parser.parse_args()
    repo, dest = args.repo.resolve(), args.output.resolve()
    if not (repo / "voice_lab.py").is_file():
        parser.error("Expected voice_lab.py at the root of the MELT checkout")
    dest.mkdir(parents=True, exist_ok=False)
    os.chdir(repo)
    sys.path.insert(0, str(repo))
    import voice_lab
    voice = json.loads((root / "june.json").read_text(encoding="utf-8"))
    score = json.loads((root / "score.json").read_text(encoding="utf-8"))
    for mode in ["directed", "profile"]:
        files = []
        for i, cue in enumerate(score):
            p = copy.deepcopy(voice)
            if mode == "directed":
                p["synthesis"].update(cue["direction"])
                p["values"][11] = p["values"][58] = cue["osc"]
            audio = voice_lab.render(p, cue["text"])
            path = dest / f"{mode}-{i:02d}.wav"
            sf.write(path, audio, s, subtype="PCM_16")
            files.append(path)
        mix = dest / (mode + ".wav")
        master(files, mix, [cue["gap"] for cue in score], [cue["gain"] for cue in score])
        print(mode, hashlib.sha256(mix.read_bytes()).hexdigest())
    raw = np.concatenate([sf.read(x, dtype="int16")[0] for x in files])
    sf.write(dest / "plain.wav", raw, s, subtype="PCM_16")
    same = hashlib.sha256((dest / "directed.wav").read_bytes()).hexdigest() == "e0d8fab409315836905eeb71ed66dc06f1161454b7a361a9fec34642c07a2ffc"
    print("Exact master match" if same else "Master differs from reference. Check dependency versions, CPU and backend.")

if __name__ == "__main__":
    main()

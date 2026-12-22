"""Render an English Kokoro dataset or compare candidate MELT profiles locally."""
import argparse
import copy
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from phonetime import features, warp

SR = 24000


def read(path):
    return path.read_text(encoding="utf8")


def put(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf8")


def profile(path, dry=False):
    p = json.loads(read(path))
    if p.get("language", "en") != "en" or p.get("engine", "kokoro") != "kokoro":
        raise ValueError("Use an English Kokoro profile")
    if dry:
        # Preserve pitch, motion and the oscillator. Use Studio's bypass logic.
        p["muted"] = sorted(set(p["muted"]) | {7, 8})
    return p


def render(p, text):
    import worker  # changes cwd, so resolve all input and output paths in main
    data = worker.run(dict(_profile=copy.deepcopy(p), text=text, language="en", engine="kokoro",
                           lex=p.get("lex", {}), quote=p.get("quote", "literal"),
                           numbers=p.get("numbers", "auto")))
    x = np.frombuffer(data.split(b"\n", 1)[1], dtype="<i2")
    if len(x) < 2400 or np.std(x) < 32 or np.mean(np.abs(x.astype(float)) >= 32766) > .001:
        raise ValueError("Check silence or clipping in " + text[:72])
    return x


def unique(lines):
    seen = set()
    for text in lines:
        text = " ".join(text.split())
        if not text:
            continue
        if "|" in text or len(text) > 1200:
            raise ValueError("One short utterance per line, without pipes")
        key = text.casefold()
        if key not in seen:
            seen.add(key)
            yield text


def corpus(args):
    lines = list(unique(read(args.prompts).splitlines()))
    if not lines or not math.isfinite(args.minutes) or args.minutes < 0:
        raise ValueError("Supply prompts and a nonnegative duration")
    p = profile(args.profile, dry=not args.wet)
    out = args.out
    out.mkdir(parents=True)
    (out / "wav").mkdir()
    put(out / "profile.json", p)
    rows, frames = [], 0
    with (out / "metadata.csv").open("w", encoding="utf8") as table:
        for i, t in enumerate(lines):
            x = render(p, t)
            f = f"wav/{i:05}.wav"
            sf.write(out / f, x, SR)
            frames += len(x)
            rows.append(dict(file=f, text=t, seconds=len(x)/SR,
                             sha256=hashlib.sha256((out/f).read_bytes()).hexdigest()))
            table.write(f"{f}|{t}\n")
            if args.minutes and frames >= args.minutes * SR * 60:
                break
    put(out / "manifest.json", rows)
    print(json.dumps(dict(clips=len(rows), seconds=frames/SR, sample_rate=SR)))
    if frames < args.minutes * SR * 60:
        raise SystemExit("Insufficient unique text. Kept the shorter dataset.")


def spectrum(x):
    from scipy.signal import welch
    hz, power = welch(x, SR, nperseg=1024)
    power = power / max(1e-12, power.sum())
    edges = [60, 160, 320, 640, 1250, 2500, 5000, 9500]
    return np.array([10*np.log10(1e-10 + power[(hz>=a)&(hz<b)].sum())
                     for a,b in zip(edges, edges[1:])])


def compare(args):
    rows = json.loads(read(args.manifest))
    if not rows or len(args.profiles) < 2:
        raise ValueError("Supply development references and at least two profiles")
    if any(row.get("split", "dev") != "dev" for row in rows):
        raise ValueError("Keep training and blind tests out of development comparisons")
    ps = [profile(path) for path in args.profiles]
    if len({r["text"].casefold().strip() for r in rows}) != len(rows):
        raise ValueError("Duplicate development line")
    out = args.out
    out.mkdir(parents=True)
    for i,p in enumerate(ps):
        put(out / f"candidate-{i}.json", p)
    scores = []
    for j, row in enumerate(rows):
        ref, sr = sf.read(args.manifest.parent / row["file"], always_2d=True)
        ref = resample_poly(ref.mean(1), SR, sr)
        guide = features(ref, SR)
        sf.write(out / f"{j}-ref.wav", ref, SR)
        for i,p in enumerate(ps):
            raw = render(p, row["text"])
            sf.write(out / f"{j}-{i}.wav", raw, SR)
            x = raw.astype(float) / 32768
            ratio = len(x)/len(ref)
            cost = warp(features(x, SR), guide)[1] if .45 < 1/ratio < 2.2 else None
            scores.append(dict(line=j, candidate=i, duration_ratio=round(ratio, 4),
                               spectral_error_db=round(float(np.mean(abs(spectrum(x)-spectrum(ref)))), 3),
                               alignment_cost=None if cost is None else round(cost, 4)))
    put(out / "scores.json", scores)
    print(json.dumps(scores, allow_nan=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(required=True)
    c = sub.add_parser("corpus", help="Generate a dry dataset with Studio's layer bypass rules")
    c.add_argument("profile", type=Path)
    c.add_argument("prompts", type=Path)
    c.add_argument("out", type=Path)
    c.add_argument("--minutes", type=float, default=0, help="Stop after the first full line beyond this target")
    c.add_argument("--wet", action="store_true", help="Keep the profile's stutter and output settings")
    c.set_defaults(run=corpus)
    m = sub.add_parser("compare", help="Audition candidate profiles on the same development lines")
    m.add_argument("manifest", type=Path)
    m.add_argument("out", type=Path)
    m.add_argument("profiles", nargs="+", type=Path)
    m.set_defaults(run=compare)
    a = parser.parse_args()
    for key, value in vars(a).items():
        if isinstance(value, Path):
            setattr(a, key, value.resolve())
    if hasattr(a, "profiles"):
        a.profiles = [p.resolve() for p in a.profiles]
    a.run(a)


if __name__ == "__main__":
    main()

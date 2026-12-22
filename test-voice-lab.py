"""Fast offline tests for voice_lab.py. No model or network required."""
import json
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import numpy as np
import voice_lab as lab

profile = Path(__file__).resolve().parent / "voices" / "serona-flow.json"
before = profile.read_bytes()
p = lab.profile(profile, dry=True)
assert set(p["muted"]) == set(json.loads(before)["muted"]) | {7, 8}
assert p["synthesis"] == json.loads(before)["synthesis"]
assert profile.read_bytes() == before
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    source = root / "sentences.txt"
    source.write_text("Hello world.\n Hello  world. \nAgain!\nFinally.\n")
    wave = (8000 * np.sin(np.arange(12000) / 20)).astype("<i2")
    args = SimpleNamespace(profile=profile, prompts=source, out=root/"data", wet=False, minutes=.015)
    with patch.object(lab, "render", return_value=wave):
        lab.corpus(args)
        f = args.out / "manifest.json"
        rows = json.loads(f.read_text())
        assert [r["text"] for r in rows] == ["Hello world.", "Again!"]
        assert [r["seconds"] for r in rows] == [.5, .5]
        assert json.loads((args.out/"profile.json").read_text()) == p
        try:
            lab.corpus(args)
            raise AssertionError("existing directory accepted")
        except FileExistsError:
            pass
        tmpout = root/"comparison"
        lab.compare(SimpleNamespace(manifest=f, profiles=[profile,profile], out=tmpout))
        stats = json.loads((tmpout/"scores.json").read_text())
        assert len(stats) == 4 and all(s["spectral_error_db"] == 0 for s in stats)
        rows[0]["split"]="test"
        f.write_text(json.dumps(rows))
        try:
            lab.compare(SimpleNamespace(manifest=f,profiles=[profile,profile],out=root/"bad"))
            raise AssertionError("evaluation data accepted")
        except ValueError:
            pass
print("PASS")

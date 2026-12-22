"""Download the English release assets once. Inference is offline."""
import os
import hashlib
from pathlib import Path
from huggingface_hub import snapshot_download

def fetch():
    target = Path(os.getenv('MELT_MODEL_DIR', Path.home()/'.local/share/melt-kokoro/en'))
    names = (Path(__file__).parent/'model.sha256').read_text().splitlines()
    checks = {name:digest for digest,name in (line.split() for line in names)}
    def matches(file):
        path = target/file
        if not path.is_file():
            return False
        with path.open('rb') as src:
            return hashlib.file_digest(src,'sha256').hexdigest() == checks[file]
    missing = [f for f in checks if not matches(f)]
    if missing:
        snapshot_download('hexgrad/Kokoro-82M', revision='f3ff3571791e39611d31c381e3a41a3af07b4987',
                          local_dir=target, allow_patterns=missing,
                          force_download=any((target/f).is_file() for f in missing))
        for f in missing:
            if not matches(f):
                raise RuntimeError(f'Verify the model source and checksum for {f}')
    print(f'Kokoro · {len(checks)-2} voices · {target}')

if __name__ == '__main__':
    fetch()

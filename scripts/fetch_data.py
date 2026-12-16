"""Acquire the locked inputs. A moving upstream URL must still match the exact recorded bytes."""
import gzip
import hashlib
import json
import shutil
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw'
LOCK = ROOT / 'data/source-lock.json'


def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def verify(path, spec):
    if not path.is_file() or path.stat().st_size != spec['bytes'] or sha(path) != spec['sha256']:
        raise ValueError(f'Locked file missing or checksum mismatch: {path.name}. Restore the pinned bytes from a cache or backup.')


def fetch():
    RAW.mkdir(exist_ok=True)
    for name, spec in json.loads(LOCK.read_text())['files'].items():
        dest = RAW / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.exists():
            verify(dest, spec)
            continue
        with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as output:
            tmp = Path(output.name)
        try:
            with (gzip.open(RAW / spec['gunzip'], 'rb') if 'gunzip' in spec
                  else urllib.request.urlopen(spec['url'], timeout=90)) as source, tmp.open('wb') as target:
                shutil.copyfileobj(source, target, 1 << 20)
            verify(tmp, spec)
            tmp.replace(dest)
        finally:
            tmp.unlink(missing_ok=True)


if __name__ == '__main__':
    fetch()

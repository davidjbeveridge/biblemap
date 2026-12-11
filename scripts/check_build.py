"""Bounded static-host release checks; run after npm run build."""
from pathlib import Path
import gzip
import json
import re

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
assert (dist / 'index.html').is_file(), 'Run npm run build first'
files = [p for p in dist.rglob('*') if p.is_file()]
assert len(files) <= 20000, f'{len(files)} files exceeds static-host free-plan bound'
oversize = [str(p.relative_to(dist)) for p in files if p.stat().st_size > 25 * 1024**2]
assert not oversize, f'Oversized static assets: {oversize}'
html = (dist / 'index.html').read_text()
assert not re.search(r'(?:src|href)=[\"\']https?://', html), 'Initial document depends on remote assets'
manifest = json.loads((dist / 'data/manifest.json').read_text())
assert manifest['stats']['tokens'] > 600000, 'Expected available OT plus NT, not a demo fixture'
assert {b['testament'] for b in manifest['books']} == {'OT', 'NT'}
universe = json.loads((dist / 'data/universe.json').read_text())
assert universe['dataset'] == manifest['dataset']
assert universe['stats']['nodes'] == manifest['stats']['passages'] + manifest['stats']['lemmas']
assert universe['stats']['crossReferences'] == manifest['stats']['crossReferences']
assert len(universe.get('literaryReferences',[])) == manifest['stats'].get('literaryReferences',0)
assert universe['stats']['edges'] == sum(universe['stats'].get(k,0) for k in ('crossReferences','lexical','literaryReferences'))
for edge in universe.get('literaryReferences',[]):
    assert 0 <= edge['source'] < universe['stats']['passages'] and 0 <= edge['target'] < universe['stats']['passages']
    assert edge['kind'] in ('quotation','allusion','echo')
for key, count, width in [('positionsFile', universe['stats']['nodes'], 12), ('crossReferencesFile', universe['stats']['crossReferences'], 8), ('lexicalFile', universe['stats']['lexical'], 8)]:
    assert (dist / 'data' / universe[key]).stat().st_size == count * width
assets = [p for p in (dist / 'assets').glob('*') if p.suffix in ('.js', '.css')]
result = {
    'files': len(files), 'bytes': sum(p.stat().st_size for p in files),
    'largestAsset': max((p.stat().st_size, str(p.relative_to(dist))) for p in files),
    'applicationAssetsGzipBytes': sum(len(gzip.compress(p.read_bytes(), mtime=0)) for p in assets),
    'corpus': manifest['stats'], 'graph': universe['stats'],
}
print(json.dumps(result, indent=2, ensure_ascii=False))
out = root / 'test-results'
out.mkdir(exist_ok=True)
(out / 'build.json').write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n')

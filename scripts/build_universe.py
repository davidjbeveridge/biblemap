"""Export the complete indexed graph to headerless little-endian buffers. No external dependencies.

Run after build_data.py. Rebuilding the layout alone needs only the existing static corpus.
Each reference pair represents one outgoing source record, including loops, parallel records
and ranges. Grouped by origin node in the same order as that passage's outgoing reference rows.
"""
import argparse
import hashlib
import json
import math
import struct
import sys
from array import array
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / 'public/data'
TURN = math.tau
GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5))
MAX_BYTES = 25 * 1024 * 1024


def json_bytes(data):
    return (json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n').encode()


def publish(path, data):
    if len(data) > MAX_BYTES:
        raise ValueError(f'Asset exceeds static-host size bound: {path.name}')
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_bytes(data)
    temp.replace(path)


def le_bytes(values):
    if values.itemsize != 4:
        raise RuntimeError('Expected 32-bit float / unsigned int arrays on this host')
    if sys.byteorder != 'little':
        values.byteswap()
    return values.tobytes()


def sphere(i, n, angle=0.0):
    """Equal-area, deterministic spacing. Positive Y is the first book in source order."""
    y = 1 - 2 * (i + .5) / n
    r = math.sqrt(max(0.0, 1-y*y))
    a = angle + GOLDEN_ANGLE*i
    return (r*math.cos(a), y, r*math.sin(a))


def variation(key):
    raw = hashlib.sha256(key.encode()).digest()
    return [v/2**32 for v in struct.unpack('<III',raw[:12])]


def generate(source=DATA, output=None):
    target = source if output is None else output
    def read(name):
        return json.loads((source/name).read_bytes())
    manifest = read('manifest.json')
    nodes, books, ids, positions = [], [], {}, array('f')
    def add(node, xyz):
        if node['id'] in ids:
            raise ValueError('Repeated node: '+node['id'])
        ids[node['id']] = len(nodes)
        nodes.append(node)
        positions.extend(xyz)

    for b_index, b in enumerate(manifest['books']):
        anchor = tuple(round(460*c,6) for c in sphere(b_index,len(manifest['books'])))
        books.append({**{k:b[k] for k in ('id','name','testament','extra')},'position':anchor})
        # The deterministic cloud per book has approximately similar point density
        # across long and short books. Each native passage gets its own position.
        n = b['passages']
        radius = 24 + 4*(n**(1/3))
        phase, _, radial_offset = variation(b['id'])
        i = 0
        for ch in b['chapters']:
            for p in read(f"chapters/{b['id'].replace(':','-')}/{ch}.json")['passages']:
                unit = sphere(i,n,TURN*phase)
                radial = ((i*math.sqrt(2) + radial_offset) % 1) ** (1/3)
                add(dict(id=p['id'],label=p['label'],kind='passage',book=b['id'],
                         testament=b['testament'],extra=b['extra']),
                    [center + u*(radius*radial) for center,u in zip(anchor,unit)])
                i += 1
        assert i == n
    n_passages = len(nodes)
    assert n_passages == manifest['stats']['passages']

    # Read one posting shard at a time. Retain the distinct passage indices
    # needed by the lexical edges (not the larger individual token lists).
    members = {}
    for n in range(128):
        for key, postings in read(f'lemmas/{n}.json').items():
            assert key not in members
            members[key] = sorted({ids[pid] for pid,_ in postings})
    lex = array('I')
    for key,label,_ in read('lemma-directory.json'):
        linked = members.pop(key)
        assert linked
        # Centroid of all distinct linked passages; repeated tokens inside one
        # passage do not add weight. A small stable offset separates exact ties.
        center = [math.fsum(positions[3*p+k] for p in linked)/len(linked) for k in range(3)]
        a,y,jitter = variation(key)
        y = 2*y - 1
        r = math.sqrt(max(0.0,1-y*y))
        unit = (r*math.cos(TURN*a),y,r*math.sin(TURN*a))
        spread = 6 + 9*jitter
        lid = len(nodes)
        add(dict(id='lemma:'+key,label=label,kind='lemma'),[v + u*spread for v,u in zip(center,unit)])
        for p in linked:
            lex.extend((p,lid))
    assert not members and len(nodes)-n_passages == manifest['stats']['lemmas']

    outgoing = [[] for _ in range(n_passages)]
    for n in range(128):
        for pid, edges in read(f'references/{n}.json').items():
            p = ids[pid]
            assert p < n_passages
            for e in edges:
                if e['direction']=='outgoing':
                    q = ids[e['target']]
                    assert q < n_passages
                    outgoing[p].append(q)
    refs = array('I')
    for p, targets in enumerate(outgoing):
        for q in targets:
            refs.extend((p,q))
    n_cross, n_lex = len(refs)//2, len(lex)//2
    assert n_cross == manifest['stats']['crossReferences']
    assert len(positions)==3*len(nodes)
    assert len(nodes) <= 2**32

    literary = []
    if manifest['stats'].get('literaryReferences', 0):
        for n in range(128):
            for pid, rows in read(f'literary-references/{n}.json').items():
                for row in rows:
                    if row['direction'] == 'outgoing':
                        literary.append(dict(id=row['id'],source=ids[pid],target=ids[row['target']],kind=row['kind']))
        literary.sort(key=lambda row: row['id'])
    assert len(literary) == manifest['stats'].get('literaryReferences', 0)

    metadata = dict(version=1,dataset=manifest['dataset'],books=books,nodes=nodes,
                    literaryReferences=literary,
                    stats=dict(nodes=len(nodes),passages=n_passages,lemmas=len(nodes)-n_passages,
                               crossReferences=n_cross,lexical=n_lex,literaryReferences=len(literary),edges=n_cross+n_lex+len(literary)))
    for prop,filename,values in [('positionsFile','positions',positions),('crossReferencesFile','references',refs),('lexicalFile','lexical',lex)]:
        blob = le_bytes(values)
        digest = hashlib.sha256(blob).hexdigest()[:16]
        metadata[prop] = f'universe/{filename}-{digest}.bin'
        publish(target/metadata[prop],blob)
    publish(target/'universe.json',json_bytes(metadata))
    return metadata


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=DATA,help='directory with the generated corpus')
    parser.add_argument('--output',type=Path,help='output directory (defaults to source)')
    opt = parser.parse_args()
    print(json.dumps(generate(opt.source,opt.output)['stats'],sort_keys=True))

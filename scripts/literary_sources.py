"""Conservative passage-level adaptation of the UBS Parallel Passage Database.

The binary edge schema can represent a UBS group with exactly two members.
The published word matches in groups with more members can match *any* other
member. Expanding these groups into pairwise quotation claims loses evidence.
"""
import re
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

UBS_REV = 'b5ec693622d2a116eb3b0442e37b7e078275e16d'
UBS_XML = f'https://github.com/ubsicap/ubs-open-license/blob/{UBS_REV}/parallel%20passages/ParallelPassages.xml'
OT_CODES = dict(zip(
    'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL'.split(),
    'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal'.split()))
NT_CODES = dict(zip(
    'MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(),
    'Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split()))
OSIS = {**OT_CODES, **NT_CODES}
# The NT sources can split, merge or omit a verse relative to a common English
# coordinate. No UBS word-level alignment to SBLGNT is available here. Keep
# known exceptions outside this passage-ID join, even if a numeric ID exists.
NT_EXCEPTIONS = {
    ('ACT',19): range(40,42), ('2CO',13): range(12,15), ('3JN',1): range(14,16),
    ('REV',12): range(17,19), ('ROM',16): range(24,28)
}
RANGE = re.compile(r'([A-Z0-9]{3}) (\d+):(\d+)(?:-(\d+))?')


def coordinates(text):
    """The locked UBS release uses only numeric verses and within-chapter ranges."""
    match = RANGE.fullmatch(text)
    if not match:
        raise ValueError('Unsupported source coordinate: ' + text)
    book, chapter, first, last = match.groups()
    if int(last or first) < int(first):
        raise ValueError('Reversed source coordinate: ' + text)
    return [(book,int(chapter),v) for v in range(int(first),int(last or first)+1)]


def limits(lines):
    result = {}
    for line in lines:
        if ' = ' in line or not re.match(r'^[A-Z0-9]{3} 1:\d+', line):
            continue
        book, *chapters = line.split()
        for entry in chapters:
            chapter, last = map(int,entry.split(':'))
            result[(book,chapter)] = last
    return result


def build_bridge(raw):
    """SIL English = Original (BHS/UBS GNT). Exclude ambiguous or split addresses."""
    eng = (raw/'sil-english.vrs.txt').read_text(encoding='utf-8-sig').splitlines()
    original = (raw/'sil-original.vrs.txt').read_text(encoding='utf-8-sig').splitlines()
    emax, omax = limits(eng), limits(original)
    forward, reverse = defaultdict(set), defaultdict(set)
    for line in eng:
        # SIL's "#!" extension mappings are active even though older readers
        # treat them as comments. The canonical example combines ACT 19:40–41.
        line = line.removeprefix('#!').strip()
        if line.startswith('#') or ' = ' not in line:
            continue
        left,right = line.removeprefix('&').split(' = ',1)
        if left[:3] not in OSIS or right[:3] not in OSIS:
            continue
        left,right = coordinates(left),coordinates(right)
        if len(left) == len(right):
            pairs = zip(left,right)
        else:
            # A split/join is not evidence for selecting one equivalent verse.
            pairs = ((e,o) for e in left for o in right)
        for e,o in pairs:
            forward[e].add(o)
            reverse[o].add(e)

    def to_english(o):
        if not 1 <= o[2] <= omax.get(o[:2],0):
            return None
        matches = reverse.get(o,{o})
        if len(matches) != 1:
            return None
        e = next(iter(matches))
        if forward.get(e,{e}) != {o} or not 1 <= e[2] <= emax.get(e[:2],0):
            return None
        return f'{OSIS[e[0]]}.{e[1]}.{e[2]}'
    return to_english


def build_literary_references(raw_path, resolver):
    """Return (by passage, coverage). Direction always runs from NT to OT."""
    raw = Path(raw_path)
    to_english = build_bridge(raw)
    xml = (raw/'ubs-parallel-passages.xml').read_bytes()
    groups = list(ET.fromstring(xml))
    lines = [i for i,line in enumerate(xml.splitlines(),1) if line.strip() == b'<Passage>']
    assert len(lines) == len(groups)
    result = defaultdict(list)
    coverage = dict(sourceGroups=len(groups),mixedGroups=0,multiMemberGroupsExcluded=0,
                    candidatePairs=0,mappedRows=0,unmappedRows=0,ntVersificationExcluded=0,unresolved=[])
    def localized(text, prefix):
        keys = [to_english(ref) for ref in coordinates(text)]
        if not keys or any(not k for k in keys):
            return None
        ids = [resolver.get(key,()) for key in keys]
        if any(len(members)!=1 or not members[0].startswith(prefix) for members in ids):
            return None
        return ids[0][0], keys[0] if len(keys)==1 else keys[0]+'–'+keys[-1]

    for i,group in enumerate(groups,1):
        members = [(v.text or '', set(v.attrib)) for v in group]
        heb = [t for t,attrs in members if attrs=={'HEB'} and t[:3] in OT_CODES]
        grk = [t for t,attrs in members if attrs=={'GRK'} and t[:3] in NT_CODES]
        if not heb or not grk:
            continue
        coverage['mixedGroups'] += 1
        if len(group)!=2 or len(heb)!=1 or len(grk)!=1:
            coverage['multiMemberGroupsExcluded'] += 1
            continue
        coverage['candidatePairs'] += 1
        nt,ot = grk[0],heb[0]
        nt_span=coordinates(nt)
        uncertain_nt=any(v in NT_EXCEPTIONS.get((book,ch),()) for book,ch,v in nt_span)
        a,b = None if uncertain_nt else localized(nt,'sbl:'), localized(ot,'lxx:')
        # Permit a native NT ID only if it agrees with BOTH the source coordinates
        # and the unique, separately checked English mapping for every interior.
        if a and any(resolver.get(to_english(ref)) != [f'sbl:{ref[0]}.{ref[1]}.{ref[2]}'] for ref in nt_span):
            a=None
            uncertain_nt=True
        if uncertain_nt:
            coverage['ntVersificationExcluded'] += 1
        if not a or not b:
            coverage['unmappedRows'] += 1
            coverage['unresolved'].append(dict(group=i,sourceRef=nt,targetRef=ot))
            continue
        coverage['mappedRows'] += 1
        row=dict(id=f'ubs-parallels:{i}',kind='quotation',sourceRef=nt,targetRef=ot,
                 attribution='UBS Parallel Passage Database © 2023 United Bible Societies',
                 citation=f'Paratext Parallel Passages, group {i} (UBS GNT / BHS coordinates)',
                 url=f'{UBS_XML}#L{lines[i-1]}',
                 note=f'UBS OT quotation parallel. English coordinates: {a[1]} → {b[1]}. Navigation opens the first verse of each range. UBS word matches belong to the source editions.')
        result[a[0]].append(dict(row,target=b[0],direction='outgoing'))
        result[b[0]].append(dict(row,target=a[0],direction='incoming'))
    return dict(result),coverage

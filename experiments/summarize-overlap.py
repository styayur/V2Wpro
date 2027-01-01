# SPDX-License-Identifier: MIT
"""Read the aggregate report (or original GitHub artifact) and print a reproducible table."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
from zipfile import ZipFile

methods=('rigid','global','regional','parallel','free','multi','surface','adaptive')
controls=('stationary','flat depth','checkerboard bias','blank','pure rotation','opposite motion split')


def read(path):
    if path.suffix=='.zip':
        with ZipFile(path) as archive:
            raw=archive.read('estimated-pair-aggregates.json')
    else:
        raw=path.read_bytes()
    return json.loads(raw),sha256(raw).hexdigest()


def selected(row,field):
    # An unavailable correction falls back to the global method. An
    # available one is always used, including when its link count is lower.
    key='corrected'+field[0].upper()+field[1:] if row.get('localField') else field
    return row[key]


def number(value):
    return '—' if value is None else f'{value:.4f}'


def summarize(report,digest):
    rows=report['rows']
    tests=report['controls']
    expected={(case,texture,dx,method) for case in ('original','warped')
              for texture in (False,True) for dx in (.12,.48,-.48) for method in methods
              if case=='original' or (dx!=.12 and method in methods[3:])}
    observed={(r['case'],r['textured'],r['dx'],r['methodUnderTest']) for r in rows}
    if observed!=expected or len(rows)!=len(expected):raise ValueError('missing or duplicate result')
    expected={(case,method) for case in controls for method in (*methods[3:],'parallel_checked')}
    if {(r['case'],r['methodUnderTest']) for r in tests}!=expected or len(tests)!=len(expected):
        raise ValueError('missing or duplicate control')
    print("""# Two-view regression measurements

These are aggregate measurements on one analytic room with estimated
depth. Each grid count is the number of pairs yielding a reciprocal link
and editable components in the existing 0.15 SDK. Global uses one scale
at native resolution. Default applies a spatial field whenever it passes
the held-out tests, even when it costs links. Half changes the sampling
grid of both cameras with the same field rule. Legacy rows evaluated for
pose alone have no grid counts.

Errors refer to accepted estimates only. Position compares raw reference
units against the generating displacement, with unknown absolute scale.
The oracle column applies an evaluation-only reference scale. Direction
and rotation use degrees. The warped inputs are reprojected estimates.
The surface and adaptive methods share the multi-start fit with dense
tracks. The Equal folds column counts zero-rotation selections out
of four trials. A dash means the choice was not evaluated or no estimate
was available. See [assumptions and methods](overlap.md).
""")
    print(f"Aggregate JSON SHA-256 `{digest}`. Torch {report['torch']}, OpenCV {report['opencv']}.")
    for case in ('original','warped'):
        print(f'\n## {case.capitalize()}\n')
        print('| Method | Poses | Global grid | Default grid | Half grid | Median position | Max position | Max rotation ° |')
        print('|---|---|---|---|---|---|---|---|')
        for method in methods:
            subset=[r for r in rows if r['case']==case and r['methodUnderTest']==method]
            if not subset:continue
            ok=[r for r in subset if r['status']=='INFERRED']
            grid=['—']*3
            if method in methods[3:]:
                grid=[sum(fn(r)>0 for r in ok) for fn in
                      (lambda r:r['editable'],lambda r:selected(r,'editable'),lambda r:selected(r,'halfEditable'))]
            error=[r['positionError'] for r in ok]
            print('|',method,'|',f'{len(ok)}/{len(subset)}','|',' | '.join(map(str,grid)),'|',
                  number(median(error) if ok else None),'|',number(max(error,default=None)),'|',
                  number(max((r['angleErrorDeg'] for r in ok),default=None)),'|')
        print('\n| Strategy | Input | Offset | Held support | Equal folds | Position | Rotation ° | Direction ° | Oracle error | Links | Components |')
        print('|---|---|---|---|---|---|---|---|---|---|---|')
        for r in rows:
            if r['case']!=case or r['methodUnderTest'] not in ('surface','adaptive'):continue
            source='rich' if r['textured'] else 'weak'
            d=r.get('diagnostics',{})
            reason=r.get('reason') or str(d['support'])+'/'+str(d['tracks'])
            counts=[selected(r,k) for k in ('links','editable')] if r['status']=='INFERRED' else ['—','—']
            print('|',r['methodUnderTest'],'|',source,'|',r['dx'],'|',reason,'|',d.get('parallelFolds','—'),'|',
                  ' | '.join(number(r.get(k)) for k in ('positionError','angleErrorDeg','directionErrorDeg','oracleSimilarityError')),
                  '|',counts[0],'|',counts[1],'|')
    print('\n## Controls\n')
    print('| Condition | Accepted by | Surface refusal |')
    print('|---|---|---|')
    for name in controls:
        subset=[r for r in tests if r['case']==name]
        ok=', '.join(r['methodUnderTest'] for r in subset if r['status']!='UNKNOWN')
        reason=next(r['reason'] for r in subset if r['methodUnderTest']=='surface')
        print('|',name,'|',ok or 'none','|',reason or 'accepted','|')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifact',type=Path)
    summarize(*read(parser.parse_args().artifact))

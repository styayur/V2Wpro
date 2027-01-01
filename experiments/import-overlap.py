# SPDX-License-Identifier: MIT
"""Export a cross-checked pair of user-owned inferred frames for the 0.15 editor.
The separate MoGe research job never runs this exporter.
"""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import cv2
import numpy as np
from overlap import solve, half_packet


def export(first_image,first_depth,second_image,second_depth,out,parallel=False,local=False,half=False,global_only=False,adaptive=False,rectilinear=False):
    here=Path(__file__).resolve().parent
    source=runpy.run_path(str(here.parent/'tools/register-rgbd.py'))
    digest=source['digest']
    identities=[digest(p) for p in (first_depth,second_depth)]
    photos=[digest(p,64000000) for p in (first_image,second_image)]
    first=source['load'](first_image,first_depth)
    second=source['load'](second_image,second_depth)
    for _,_,K in (first,second):
        if not np.isfinite(K).all() or min(K[:2])<=0:raise ValueError('invalid intrinsics')
    if sum([parallel,adaptive,rectilinear])>1 or local and (global_only or rectilinear):
        raise ValueError('incompatible options')
    cv2.setNumThreads(1)
    fields=[]
    try:
        result=solve(first,second,parallel,surface=not (parallel or rectilinear),adaptive=adaptive,
                     rectilinear=rectilinear,check_motion=True,
                     fields=fields if not global_only else None)
    except (cv2.error,np.linalg.LinAlgError,FloatingPointError):
        return dict(status='UNKNOWN',reason='degenerate camera solution')
    if result['status']!='INFERRED':return result
    reference=first_depth.read_bytes()
    raw=second_depth.read_bytes()
    if [hashlib.sha256(b).hexdigest() for b in [reference,raw]]!=identities or photos!=[
        digest(p,64000000) for p in (first_image,second_image)]:
        raise ValueError('changed input')
    target=json.loads(raw)
    if 'overlap' in target or 'overlap' in json.loads(reference):
        raise ValueError('requires original, uncorrected frames')
    if local and not fields:return dict(status='UNKNOWN',reason='local scale field unsupported')
    local=bool(fields)
    target['depth']=(fields[0] if local else second[1]*result['relativeScale']).ravel().tolist()
    target['overlap']=dict(original=identities[1],reference=identities[0],scale=result['relativeScale'],
                           metric='UNKNOWN',local=local,half=half)
    target['backend']=(target['backend'][:76]+' · aligned overlap')
    encode=lambda r:(json.dumps(r,separators=(',',':'),allow_nan=False)+'\n').encode()
    if half:
        packet=half_packet(json.loads(reference))
        packet.update(overlap=dict(original=identities[0],half=True,metric='UNKNOWN'))
        reference=encode(packet)
        target=half_packet(target)
    current=encode(target)
    if max(len(reference),len(current))>24000000:raise ValueError('aligned depth size')
    pose=dict(status='INFERRED',metric='UNKNOWN',reference=hashlib.sha256(reference).hexdigest(),current=hashlib.sha256(current).hexdigest(),
              pairs=result['pairs'],overlap=dict(photos=photos,parallel=parallel,adaptive=adaptive,local=local,half=half,diagnostics=result['diagnostics']))
    if rectilinear:pose['overlap']['rectilinear']=True
    pair=encode(pose)
    if len(pair)>64000:raise ValueError('pair size')
    request=dict(reference=reference.decode('utf8'),current=current.decode('utf8'),registration=pose)
    counts=json.loads(subprocess.check_output(['node',here/'verify-overlap.mjs'],input=encode(request)))
    if not counts['editable']:return dict(status='UNKNOWN',reason='no reciprocal editable patch')
    out.mkdir(parents=True,exist_ok=False)
    for file,content in [('reference.depth.json',reference),('current.depth.json',current),('alignment.pairs.json',pair)]:
        (out/file).write_bytes(content)
    return dict(status='INFERRED',metric='UNKNOWN',local=local,half=half,**counts,diagnostics=result['diagnostics'])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('first_image','first_depth','second_image','second_depth','out'):
        parser.add_argument(arg,type=Path)
    rotation=parser.add_mutually_exclusive_group()
    rotation.add_argument('--adaptive',action='store_true',help='Test a nested zero-rotation model on sparse tracks.')
    rotation.add_argument('--rectilinear',action='store_true',help='Only for calibrated architectural views near the same three axes, global scale only.')
    rotation.add_argument('--parallel',action='store_true',help='Only for cameras with independently known equal orientation.')
    scaling=parser.add_mutually_exclusive_group()
    scaling.add_argument('--global-only',action='store_true',help='Disable spatial scale correction.')
    scaling.add_argument('--local',action='store_true',help='Require held support for a spatial scale field.')
    parser.add_argument('--half',action='store_true',help='Project patches on a new half-resolution grid.')
    try:
        report=export(**vars(parser.parse_args()))
    except (ValueError,OSError,KeyError,TypeError) as exc:
        parser.error(str(exc))
    print(json.dumps(report,allow_nan=False))
    if report['status']!='INFERRED':raise SystemExit(2)

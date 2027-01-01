"""Repeat the existing noncommercial MoGe-2 ViT-S research exercise without exporting model outputs."""
import json
import os
import runpy
import subprocess
import tempfile
from pathlib import Path
import torch
import cv2
import numpy as np
from overlap import solve
from moge.model.v2 import MoGeModel

root = Path(os.environ['RUNNER_TEMP'])
original = runpy.run_path('experiments/register-room.py', init_globals={'torch': torch})
view = original['view']
torch.set_num_threads(min(torch.get_num_threads(),4))
view.__wrapped__.__globals__['model'] = MoGeModel.from_pretrained(str(root/'model.pt')).eval().cpu()
landmarks = original['landmarks']
cv2.setNumThreads(1)
raw = []
controls=[]

def packet(frame,scale=1.):
    _,depth,(fx,fy,cx,cy)=frame
    return dict(origin='inferred',backend='MoGe 2 research, relative depth',width=depth.shape[1],height=depth.shape[0],
                fx=fx,fy=fy,cx=cx,cy=cy,depth=(depth*scale).ravel().tolist())

def project(first,second,result):
    if result['status']!='INFERRED':return
    payload=dict(reference=packet(first),current=packet(second,result['relativeScale']),pairs=result['pairs'])
    counts=subprocess.check_output(['node','experiments/estimated-import.mjs'],
        input=json.dumps(payload,allow_nan=False).encode())
    result.update(json.loads(counts))

def compared(first,second):
    for label,parallel in [('parallel',True),('free',False)]:
        r=solve(first,second,parallel)
        yield label,r

def negatives(first,second):
    image,z,k=second
    y,x=np.indices(z.shape)
    yield 'stationary',first,first
    yield 'flat depth',(first[0],np.ones_like(z),k),(image,np.ones_like(z),k)
    yield 'checkerboard bias',first,(image,z*np.where((x//50+y//55)%2,.74,1.26),k)
    yield 'blank',first,(np.zeros_like(image),z,k)
    # A genuine rotation-only camera update. Warp both bearings and optical Z.
    image,z,k=first
    K=np.array([[k[0],0,k[2]],[0,k[1],k[3]],[0,0,1.]])
    R=cv2.Rodrigues(np.array([.02,.06,-.01]))[0]
    factor=R[2,0]*(x-k[2])/k[0]+R[2,1]*(y-k[3])/k[1]+R[2,2]
    H=K@R@np.linalg.inv(K)
    warp=lambda a:cv2.warpPerspective(a,H,z.shape[::-1])
    yield 'pure rotation',first,(warp(image),warp(z*factor),k)

for textured in (False, True):
    ref = view(0, textured)
    for dx in (.12,.48,-.48):
        other = view(dx, textured)
        for label, options in (('rigid', dict(align_depth=False)), ('global',dict(align_regions=False)), ('regional',{})):
            result=landmarks(ref,other,**options)
            raw.append(dict(dx=dx, textured=textured, methodUnderTest=label, **result))
            print(label,dx,textured,result.get('reason',result['status']),flush=True)
        for label,r in compared(ref,other):
            project(ref,other,r)
            raw.append(dict(dx=dx,textured=textured,methodUnderTest=label,**r))
            print(label,dx,textured,r.get('reason',r['status']),r.get('diagnostics'),flush=True)
    if textured:
        for name,first,second in negatives(ref,other):
            for label,r in compared(first,second):
                controls.append(dict(case=name,methodUnderTest=label,status=r['status'],reason=r.get('reason')))
with tempfile.TemporaryDirectory() as d:
    path=Path(d)/'correspondences'
    path.write_text(''.join(json.dumps(row)+'\n' for row in raw))
    result=json.loads(subprocess.check_output(['node','experiments/register-room.mjs',path]))
keys=('textured','dx','methodUnderTest','status','reason','metric','positionError','angleErrorDeg','rms','inliers','anchors','diagnostics','links','editable')
rows=[{key:r[key] for key in keys if key in r} for r in result['rows']]
assert len(rows)==30
for name in ('rigid','global','regional','parallel','free'):
    accepted=[r for r in rows if r['methodUnderTest']==name and r['status']=='INFERRED']
    print(name,len(accepted),'/6',[(r['dx'],r['textured'],r['positionError'],r['angleErrorDeg']) for r in accepted])
summary=dict(scope='Analytic RGB, MoGe-2 estimated depth, known horizontal FOV. No acceptance threshold based on ground truth.',torch=torch.__version__,opencv=cv2.__version__,rows=rows,controls=controls)
Path('estimated-pair-aggregates.json').write_text(json.dumps(summary,indent=2)+'\n')

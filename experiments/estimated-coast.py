# SPDX-License-Identifier: MIT
"""Repeat the existing noncommercial MoGe-2 ViT-S research exercise without exporting model outputs."""
import json
import os
import runpy
import subprocess
from pathlib import Path
import torch
import cv2
import numpy as np
from overlap import solve, half_packet
from moge.model.v2 import MoGeModel

architectural=os.environ.get('RECTILINEAR')=='1'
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
    def apply(data):
        counts=subprocess.check_output(['node','experiments/estimated-import.mjs'],
            input=json.dumps(data,allow_nan=False).encode())
        return json.loads(counts)
    result.update(apply(payload))
    coarse=apply(dict(reference=half_packet(payload['reference']),
                      current=half_packet(payload['current']),pairs=result['pairs']))
    result.update(halfLinks=coarse['links'],halfEditable=coarse['editable'])

def compared(first,second,*,controls=False):
    methods=[('parallel',dict(parallel=True)),('free',{}),('multi',dict(multistart=True)),
             ('surface',dict(surface=True)),('adaptive',dict(adaptive=True))]
    if architectural:methods=[('adaptive',dict(adaptive=True)),('rectilinear',dict(rectilinear=True))]
    elif controls:methods.append(('parallel_checked',dict(parallel=True,check_motion=True)))
    multi=None
    for label,settings in methods:
        # Dense tracks already support a direct free pose. Report the exact
        # same model for this branch of the two sparse fallback strategies.
        if label in ('surface','adaptive') and multi and multi['diagnostics'].get('tracks',0)>=100:
            yield label,dict(multi,diagnostics=dict(multi['diagnostics'],imageRefined=False))
            continue
        fields=[]
        r=solve(first,second,fields=fields if not controls else None,**settings)
        if not controls:
            project(first,second,r)
            r['localField']=bool(fields)
            if fields:
                trial=dict(r,relativeScale=1.)
                project(first,(second[0],fields[0],second[2]),trial)
                r['correctedLinks']=trial['links']
                r['correctedEditable']=trial['editable']
                r['correctedHalfLinks']=trial['halfLinks']
                r['correctedHalfEditable']=trial['halfEditable']
        if label=='multi':multi=r
        yield label,r


def rotate(frame,rotation):
    image,z,k=frame
    y,x=np.indices(z.shape)
    K=np.array([[k[0],0,k[2]],[0,k[1],k[3]],[0,0,1.]])
    R=cv2.Rodrigues(np.asarray(rotation))[0]
    factor=R[2,0]*(x-k[2])/k[0]+R[2,1]*(y-k[3])/k[1]+R[2,2]
    H=K@R@np.linalg.inv(K)
    warp=lambda a:cv2.warpPerspective(a,H,z.shape[::-1])
    flip=np.diag([1.,-1.,-1.])
    return (warp(image),warp(z*factor),k),(flip@R.T@flip).ravel().tolist()

def rerender(dx,rotation):
    # Blind estimate on a fresh projection. No depth or RGB warp, no
    # rotation metadata passed to the model or registration.
    R=cv2.Rodrigues(np.asarray(rotation))[0]
    rgb,_,fov=runpy.run_path('experiments/metric-room.py')['room_rgb'](dx,orientation=R)
    tensor=torch.from_numpy(rgb).float().permute(2,0,1)
    with torch.inference_mode():
        model=view.__wrapped__.__globals__['model']
        out=model.infer(tensor,num_tokens=1200,use_fp16=False,fov_x=float(fov))
        z=np.where(out['mask'].numpy(),out['depth'].numpy(),0.)
    flip=np.diag([1.,-1.,-1.])
    return ((255*tensor.numpy().mean(0)).astype(np.uint8),z,np.array([370.,370.,239.5,159.5])),(flip@R.T@flip).ravel().tolist()


def negatives(first,second,textured):
    image,z,k=second
    y,x=np.indices(z.shape)
    yield 'stationary',first,first
    yield 'flat depth',(first[0],np.ones_like(z),k),(image,np.ones_like(z),k)
    yield 'checkerboard bias',first,(image,z*np.where((x//50+y//55)%2,.74,1.26),k)
    yield 'blank',first,(np.zeros_like(image),z,k)
    rotated,_=rotate(first,[.02,.06,-.01])
    yield 'pure rotation',first,rotated
    alt=view(.48,textured)
    mask=x<.48*z.shape[1]
    mixed=(np.where(mask,alt[0],image),np.where(mask,alt[1],z),k)
    yield 'opposite motion split',first,mixed


def evaluate(first,second,dx,textured,unit,rotation=None,rendered=False):
    expected=np.eye(3).ravel().tolist() if rotation is None else rotation
    category='original' if rotation is None else 'warped'
    if rendered:category='rendered'
    def save(label,r):
        raw.append(dict(dx=dx,textured=textured,case=category,methodUnderTest=label,
                        unit=unit,expectedRotation=expected,**r))
        print(category,label,dx,textured,r.get('reason',r['status']),r.get('editable'),
              r.get('correctedEditable'),r.get('diagnostics'),flush=True)
    if rotation is None and not architectural:
        for label,options in [('rigid',dict(align_depth=False)),('global',dict(align_regions=False)),('regional',{})]:
            save(label,landmarks(first,second,**options))
    for label,r in compared(first,second):save(label,r)


for textured in (False, True):
    ref=view(0,textured)
    # Evaluation-only scale diagnostic. Never fed to the pose estimators.
    truth=original['room'](0)[1]
    valid=ref[1]>0
    unit=float(np.median(truth[valid]/ref[1][valid]))
    for dx in (.12,.48,-.48):
        other=view(dx,textured)
        evaluate(ref,other,dx,textured,unit)
        if abs(dx)>.4:
            rotated,orientation=rotate(other,[.025,.05,-.014])
            evaluate(ref,rotated,dx,textured,unit,orientation)
            if architectural and not textured:
                fresh,angle=rerender(dx,[.025,.05,-.014])
                evaluate(ref,fresh,dx,textured,unit,angle,True)
    if textured or architectural:
        for name,first,second in negatives(ref,other,textured):
            for label,r in compared(first,second,controls=True):
                controls.append(dict(case=name,textured=textured,methodUnderTest=label,status=r['status'],reason=r.get('reason')))
result=json.loads(subprocess.check_output(['node','experiments/estimated-pose.mjs'],
    input=json.dumps(raw,allow_nan=False).encode()))
keys=('case','textured','dx','methodUnderTest','status','reason','metric','positionError','angleErrorDeg',
      'directionErrorDeg','oracleSimilarityError','rms','inliers','anchors','diagnostics','links','editable',
      'localField','correctedLinks','correctedEditable','halfLinks','halfEditable',
      'correctedHalfLinks','correctedHalfEditable')
rows=[{key:r[key] for key in keys if key in r} for r in result]
assert (len(rows),len(controls))==((24,24) if architectural else (68,36))
for name in sorted({r['methodUnderTest'] for r in rows}):
    accepted=[r for r in rows if r['case']=='original' and r['methodUnderTest']==name and r['status']=='INFERRED']
    print(name,len(accepted),'/6',[(r['dx'],r['textured'],r['positionError'],r['angleErrorDeg']) for r in accepted])
print('Controls',controls)
summary=dict(scope='Analytic RGB, MoGe-2 estimated depth, known horizontal FOV. Original six plus four reprojected rotation stress tests. No threshold or model selected on ground truth.',
             torch=torch.__version__,opencv=cv2.__version__,rows=rows,controls=controls)
if architectural:
    summary['scope']='Original six analytic RGB pairs, four rotated estimates and two freshly ray-cast weak-texture views with independent depth inference. Same room, known FOV, development only.'
Path('estimated-pair-aggregates.json').write_text(json.dumps(summary,indent=2)+'\n')

"""Repeat the existing noncommercial MoGe-2 ViT-S research exercise without exporting model outputs."""
import json
import os
import runpy
import subprocess
import tempfile
from pathlib import Path
import torch
import cv2
from moge.model.v2 import MoGeModel

root = Path(os.environ['RUNNER_TEMP'])
original = runpy.run_path('experiments/register-room.py', init_globals={'torch': torch})
view = original['view']
torch.set_num_threads(min(torch.get_num_threads(),4))
view.__wrapped__.__globals__['model'] = MoGeModel.from_pretrained(str(root/'model.pt')).eval().cpu()
landmarks = original['landmarks']
cv2.setNumThreads(1)
raw = []
for textured in (False, True):
    ref = view(0, textured)
    for dx in (.12,.48,-.48):
        other = view(dx, textured)
        for label, options in (('rigid', dict(align_depth=False)), ('global',dict(align_regions=False)), ('regional',{})):
            result=landmarks(ref,other,**options)
            raw.append(dict(dx=dx, textured=textured, methodUnderTest=label, **result))
            print(label,dx,textured,result.get('reason',result['status']),flush=True)
with tempfile.TemporaryDirectory() as d:
    path=Path(d)/'correspondences'
    path.write_text(''.join(json.dumps(row)+'\n' for row in raw))
    result=json.loads(subprocess.check_output(['node','experiments/register-room.mjs',path]))
keys=('textured','dx','methodUnderTest','status','reason','metric','positionError','angleErrorDeg','rms','inliers','anchors')
rows=[{key:r[key] for key in keys if key in r} for r in result['rows']]
assert len(rows)==18
for name in ('rigid','global','regional'):
    accepted=[r for r in rows if r['methodUnderTest']==name and r['status']=='INFERRED']
    print(name,len(accepted),'/6',[(r['dx'],r['textured'],r['positionError'],r['angleErrorDeg']) for r in accepted])
summary=dict(scope='Analytic RGB, MoGe-2 estimated depth, known horizontal FOV. No acceptance threshold based on ground truth.',torch=torch.__version__,opencv=cv2.__version__,rows=rows)
Path('estimated-pair-aggregates.json').write_text(json.dumps(summary,indent=2)+'\n')

"""Exercise only OpenScene's NumPy projection primitive on an analytic RGB-D fixture."""
import ast
import hashlib
import json
import runpy
import sys
import time
from pathlib import Path
import numpy as np

# Bind execution to the reviewed source. TensorFlow is only used by unrelated
# feature extraction routines in the same file. Do not import those routines.
code=Path(sys.argv[1],"scripts/feature_fusion/fusion_util.py").read_bytes()
if hashlib.sha256(code).hexdigest()!='9657c8735769933eee5673b46d959c85288562398c25c5b8fafb1195d7480d0f':
    raise ValueError("Expected OpenScene 0f369bc7 fusion_util.py")
node=next(n for n in ast.parse(code).body if isinstance(n,ast.ClassDef) and n.name=="PointCloudToImageMapper")
context=dict(np=np)
exec(compile(ast.Module(body=[node],type_ignores=[]),"fusion_util.py","exec"),context)
mapper=context["PointCloudToImageMapper"]
room=runpy.run_path(str(Path(__file__).with_name("metric-room.py")))["room"]
w,h,f=480,320,370
K=np.array([[f,0,(w-1)/2],[0,f,(h-1)/2],[0,0,1]])
_,z,_=room()
y,x=np.indices(z.shape)
xyz=np.stack([(x-K[0,2])*z/f,(y-K[1,2])*z/f,z],axis=-1).reshape(-1,3)
rows=[]
for dx in [0.,.48,-.48]:
    pose=np.eye(4)
    pose[0,3]=dx
    _,target,_=room(dx)
    for epsilon in [None,.25,.03,.01]:
        project=mapper((w,h),intrinsics=K,visibility_threshold=epsilon)
        start=time.perf_counter()
        a=project.compute_mapping(pose,xyz,depth=None if epsilon is None else target)
        elapsed=time.perf_counter()-start
        ok=a[:,2]==1
        sampled=target[a[ok,0],a[ok,1]]
        delta=np.abs(xyz[ok,2]-sampled)
        rows.append(dict(translation=dx,threshold=epsilon,seconds=elapsed,
            kept=int(ok.sum()),disagreeOver10cm=int(np.sum(delta>.10)),
            medianDeltaM=float(np.median(delta)),bytes=a.nbytes))
print(json.dumps(dict(scope="PointCloudToImageMapper only, pixel centre depth disagreement",
    commit="0f369bc73d0724ae24b5e46bbada193f8ee9d193",points=len(xyz),rows=rows),indent=2))

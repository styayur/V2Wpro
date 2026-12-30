"""Controlled drift on the repository room. Requires NumPy and OpenCV.
Pass the JSONL output through experiments/register-room.mjs for pose errors.
"""
from pathlib import Path
import json
import runpy
import numpy as np

root=Path(__file__).resolve().parent
room=runpy.run_path(str(root/"metric-room.py"))["room_rgb"]
register=runpy.run_path(str(root.parent/"tools/register-rgbd.py"))["landmarks"]
pigment=np.random.default_rng(601).uniform(.55,1.,(1024,1024))


def frame(dx,drift=1.,conflict=False):
    rgb,z,_=room(dx)
    y,x=np.indices(z.shape)
    X=dx+(x-239.5)*z/370
    Y=(y-159.5)*z/370
    texture=pigment[np.floor((Y+.7*z)*9).astype(int)%1024,np.floor((X+.3*z)*9).astype(int)%1024]
    image=(255*rgb.mean(-1)*texture).astype(np.uint8)
    if conflict:
        drift=np.where(x>235,1.12,.87)
    return image,z*drift,np.array([370.,370.,239.5,159.5])


if __name__=="__main__":
    base=frame(0.)
    for dx in [.12,.48,-.48]:
        for scale in [1.,.91,1.09,"conflict"]:
            current=frame(dx,scale,scale=="conflict")
            for align in [False,True]:
                result=register(base,current,align_depth=align)
                print(json.dumps(dict(dx=dx,scale=scale,align=align,**result),allow_nan=False))

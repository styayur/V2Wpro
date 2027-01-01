"""Controlled drift on the repository room. Requires NumPy and OpenCV.
Pass the JSONL output through experiments/register-room.mjs for pose errors.
"""
from pathlib import Path
import json
import hashlib
import sys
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


def packets(path):
    """Analytic depths encoded as inferred packets for the editor interface test."""
    path.mkdir(parents=True,exist_ok=True)
    def write(name,view):
        _,z,(fx,fy,cx,cy)=view
        packet=dict(origin="inferred",backend="analytic room fixture",width=z.shape[1],
                    height=z.shape[0],fx=fx,fy=fy,cx=cx,cy=cy,depth=z.ravel().tolist())
        data=json.dumps(packet,allow_nan=False).encode()
        (path/(name+".depth.json")).write_bytes(data)
        return hashlib.sha256(data).hexdigest()
    base=frame(0.)
    ref=write("base",base)
    y,x=np.indices(base[0].shape)
    masked=frame(.12,.88+.24*x/479)
    masked[1][:,100:200]=0.
    masked[1][90:170,240:310]*=1.35
    for name,dx,view in [
        ("left",-.48,frame(-.48,conflict=True)),
        ("near",.12,frame(.12,conflict=True)),
        ("right",.48,frame(.48,conflict=True)),
        ("horizontal",.48,frame(.48,np.where(y<195,.91,1.08))),
        ("shifted",.48,frame(.48,np.where(x<172,1.07,.92))),
        ("gradient",.48,frame(.48,.88+.24*x/479)),
        ("oblique",-.48,frame(-.48,.905+.14*x/479+.048*y/319)),
        ("masked",.12,masked),
        ("radial",.12,frame(.12,.89+.2*((x-240)**2+(y-160)**2)/83200)),
        ("checkerboard",.48,frame(.48,np.where((x//78+y//78)%2,1.12,.87))),
        ("stationary",0.,frame(0.,conflict=True)),
    ]:
        other=write(name,view)
        for regional in (False,True):
            result=register(base,view,align_regions=regional)
            print(json.dumps(dict(dx=dx,case=name,regional=regional,**result),allow_nan=False))
            if regional:
                pair=dict(reference=ref,current=other,**result)
                (path/(name+".pairs.json")).write_text(json.dumps(pair,allow_nan=False),"utf8")


if __name__=="__main__":
    if len(sys.argv)==2:
        packets(Path(sys.argv[1]))
        sys.exit(0)
    base=frame(0.)
    for dx in [.12,.48,-.48]:
        for scale in [1.,.91,1.09,"conflict"]:
            current=frame(dx,scale,scale=="conflict")
            for align in [False,True]:
                result=register(base,current,align_depth=align)
                print(json.dumps(dict(dx=dx,scale=scale,align=align,**result),allow_nan=False))

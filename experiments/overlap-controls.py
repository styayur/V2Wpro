# SPDX-License-Identifier: MIT
"""Small analytic probes for the geometry. Run separately from the model study."""
from pathlib import Path
import json
import runpy
import cv2
import numpy as np
from overlap import half_packet, solve

root=Path(__file__).resolve().parent
room=runpy.run_path(str(root/'metric-room.py'))['room_rgb']
textured=runpy.run_path(str(root/'coast-registration.py'))['frame']


def weak(dx):
    rgb,z,_=room(dx)
    return (rgb.astype(np.float32).mean(-1)*255).astype(np.uint8),z,np.array([370.,370.,239.5,159.5])


def inspect(name,a,b,**mode):
    r=solve(a,b,**mode)
    d=r['diagnostics']
    print(json.dumps(dict(analytic=name,status=r['status'],reason=r.get('reason'),
                          tracks=d.get('tracks'),votes=d.get('support'),spread=d.get('rotationSpread'))))
    return r


if __name__=='__main__':
    cv2.setNumThreads(1)
    a,b=weak(0.),weak(.48)
    inspect('repetitive floor, sparse',a,b,multistart=True)
    inspect('repetitive floor, with direct probes',a,b,surface=True)
    clean=textured(0.)
    left,right=textured(.48),textured(-.48)
    mask=np.indices(a[0].shape)[1]<.48*a[0].shape[1]
    mixed=tuple(np.where(mask,x,y) for x,y in zip(left[:2],right[:2]))+(left[2],)
    for name,frame in [
        ('opposite motion',mixed),
        ('blank image',(np.zeros_like(left[0]),left[1],left[2])),
        ('no depth',(left[0],np.zeros_like(left[1]),left[2])),
    ]:
        assert inspect(name,clean,frame,surface=True)['status']=='UNKNOWN'
    h,w=32,32
    depths=np.ones((h,w))
    depths[2,0]=0
    depths[0,2]=2
    small=half_packet(dict(width=w,height=h,fx=80.,fy=80.,cx=15.5,cy=15.5,depth=depths.ravel().tolist()))
    assert small['cx']==7.5 and small['fx']==40 and small['depth'][0]==1
    assert small['depth'][1]==0 and small['depth'][16]==0

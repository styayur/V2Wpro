import sys
import json
import runpy
from pathlib import Path
import numpy as np

here=Path(__file__).resolve().parent
room=runpy.run_path(str(here/"metric-room.py"))["room"]
landmarks=runpy.run_path(str(here.parent/"tools/register-rgbd.py"))["landmarks"]
model=None
if __name__=="__main__" and len(sys.argv)>1:
    import torch
    from moge.model.v2 import MoGeModel
    torch.set_num_threads(4)
    model=MoGeModel.from_pretrained(sys.argv[1]).eval().cpu()

from functools import lru_cache
@lru_cache(maxsize=8)
def view(dx,texture):
    im,z,_=room(dx)
    y,x=np.indices(z.shape)
    f=370.
    X=dx+(x-239.5)*z/f
    Y=(y-159.5)*z/f
    pixel=im.numpy().mean(0)
    if texture:
        # Fixed world-space stipple to test weak vs rich surface texture.
        pigment=np.random.default_rng(601).uniform(.55,1.,(1024,1024))
        intensity=pigment[np.floor((Y+.7*z)*9).astype(int)%1024,
                          np.floor((X+.3*z)*9).astype(int)%1024]
        pixel=pixel*intensity
        if model:im=im*torch.from_numpy(intensity).float()
    if model:
        with torch.inference_mode():
            out=model.infer(im,num_tokens=1200,use_fp16=False,fov_x=float(np.degrees(2*np.arctan(240/f))))
            z=np.where(out["mask"].numpy(),out["depth"].numpy(),0.)
    return (255*pixel).astype(np.uint8),z,np.array([f,f,239.5,159.5])


if __name__=="__main__":
    import time
    experiment="--study-scale" in sys.argv[2:]
    for textured in (False,True):
        for dx in ([.12,.48,-.48,-.24,.27,-.67,.71] if experiment else [.12,.48,-.48]):
            ref,other=view(0,textured),view(dx,textured)
            for relative in ([False,True] if experiment else [False]):
                start=time.perf_counter()
                record=landmarks(ref,other,research_scale=relative)
                if experiment:
                    record.update(model="relative" if relative else "rigid",seconds=time.perf_counter()-start)
                else:
                    record["depth"]="MoGe-2, known fov" if model else "analytic"
                print(json.dumps(dict(dx=dx,textured=textured,**record)))
    blank=(np.zeros((320,480),np.uint8),np.ones((320,480)),np.array([370,370,239.5,159.5]))
    assert landmarks(blank,blank)["status"]=="UNKNOWN"

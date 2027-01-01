"""Analytic RGB-D fixture, no external input or model data is stored in the repository."""
import json
import sys
import time
import numpy as np


def room_rgb(camera_x=0.,h=320,w=480,orientation=None):
    f=w*370./480
    camera=np.array([camera_x,0.,0.])
    v, u = np.indices((h, w))
    x, y = (u-(w-1)*.5)/f, (v-(h-1)*.5)/f
    # R maps the world to the observed camera. Intersect rays in world
    # coordinates, then recover optical Z for the rotated camera.
    if orientation is not None:
        direction=np.stack([x,y,np.ones_like(x)],axis=-1)@orientation
        norm=direction[:,:,2]
        assert norm.min()>.25
        x,y=direction[:,:,0]/norm,direction[:,:,1]/norm
    z = np.minimum(np.where(y > 0, 1.65/y, -1.45/y), np.minimum(9, (3-np.sign(x)*camera_x)/np.abs(x)))
    X, Y = camera_x+x*z, y*z
    board = (np.floor(X*2) + np.floor(z*2)) % 2
    floor = np.stack([.39+.16*board,.34+.14*board,.29+.1*board],axis=-1)
    rgb = np.where((Y>1.64999)[...,None], floor, [.88,.84,.76])
    rgb[np.abs(X)>2.99999] = [.61,.69,.71]
    rgb[np.abs(Y+1.45)<1e-5] = [.97,.95,.9]
    for lo, hi, color in [
            ((-1.75,.45,3.7),(-.54,1.65,4.9),[.69,.18,.09]),
            ((.4,-.32,5.1),(1.54,1.65,6.5),[.18,.46,.48]),
            ((-.36,1.08,2.8),(.21,1.65,3.4),[.85,.61,.28])]:
        ray = np.stack([x,y,np.ones_like(x)],axis=-1)
        lo, hi = lo-camera, hi-camera
        near, far = np.minimum(lo/ray, hi/ray), np.maximum(lo/ray, hi/ray)
        enter = near.max(-1)
        valid = (enter>0) & (enter<far.min(-1)) & (enter<z)
        z[valid] = enter[valid]
        rgb[valid] = np.array(color)*np.array([.68,1.18,.89])[near.argmax(-1)[valid],None]
    rgb *= np.exp(-.028*z)[...,None]
    if orientation is not None:z/=norm
    return rgb, z, np.degrees(2*np.arctan(w/(2*f)))


def room(camera_x=0.,h=320,w=480):
    import torch
    rgb,z,fov=room_rgb(camera_x,h,w)
    return torch.from_numpy(rgb).float().permute(2,0,1), z, fov


def metrics(d, z):
    valid = np.isfinite(d) & (d>0)
    if not valid.any():
        return dict(valid=0)
    z, d = z[valid], d[valid]
    scale = np.median(z/d)
    return dict(valid=int(valid.sum()), absRel=float(np.mean(abs(d-z)/z)),
                alignedAbsRel=float(np.mean(abs(scale*d-z)/z)), scale=float(scale),
                rmse=float(np.sqrt(np.mean((d-z)**2))))


if __name__ == "__main__":
    import torch
    from moge.model.v2 import MoGeModel
    torch.set_num_threads(6)
    model = MoGeModel.from_pretrained(sys.argv[1]).eval().cpu()
    image, z, fov = room()
    results = dict(shape=z.shape, oracleConstant=metrics(np.full_like(z,np.median(z)),z))
    with torch.inference_mode():
        for label, f in [('estimatedFov', None), ('knownFov', float(fov))]:
            start = time.perf_counter()
            output = model.infer(image, num_tokens=1200, use_fp16=False, fov_x=f)
            results[label] = dict(seconds=time.perf_counter()-start, **metrics(output['depth'].numpy(), z))
    print(json.dumps(results,indent=2))

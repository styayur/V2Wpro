"""Two calibrated synthetic views. Only aggregate errors leave this process."""
from functools import partial
from pathlib import Path
from unittest.mock import patch
import hashlib
import json
import runpy
import sys
import time

import numpy as np
import torch
from safetensors.torch import load_file
from vggt.models.vggt import VGGT
from vggt.utils.pose_enc import pose_encoding_to_extri_intri

ROOM=runpy.run_path(str(Path(__file__).with_name("metric-room.py")))
DIGEST='f164acf60724910d8fe1578bb499d800850c7bb0948db7555c413f9fbe60467e'


def scaffold():
    # The constructor reads its stochastic-depth schedule immediately.
    # Allocate just that small array on CPU. Weights will be mapped once.
    with torch.device("meta"),patch("torch.linspace",partial(torch.linspace,device="cpu")):
        return VGGT()


def experiment(model,baseline,h=224,w=336):
    x0,z0,_=ROOM["room"](0.,h,w)
    x1,z1,_=ROOM["room"](baseline,h,w)
    start=time.perf_counter()
    with torch.inference_mode():
        pred=model(torch.stack([x0,x1]))
        extri,intri=pose_encoding_to_extri_intri(pred["pose_enc"],(h,w))
    elapsed=time.perf_counter()-start
    rotations=extri[0,:,:,:3].numpy()
    translations=extri[0,:,:,3].numpy()
    centers=-np.einsum('nij,ni->nj',rotations,translations)
    displacement=rotations[0]@(centers[1]-centers[0])
    length=np.linalg.norm(displacement)
    rotation=rotations[0]@rotations[1].T
    def degrees(cos):
        return float(np.degrees(np.arccos(np.clip(cos,-1.,1.))))
    depth=pred["depth"][0,...,0].numpy()
    truth=np.stack([z0,z1])
    m=ROOM["metrics"](depth,truth)
    return dict(shape=[2,h,w],seconds=elapsed,baselineM=baseline,
                relativeRotationErrorDeg=degrees((np.trace(rotation)-1)/2),
                directionErrorDeg=degrees(displacement[0]*np.sign(baseline)/length) if length>1e-9 and baseline else None,
                valid=m["valid"],pooledMedianAlignedAbsRel=m["alignedAbsRel"],
                alignedBaselineM=float(length*m["scale"]),scale="UNKNOWN",
                estimatedFocalPixels=intri[0,:,0,0].tolist(),targetFocalPixels=w*370/480)


if __name__=="__main__":
    torch.set_num_threads(6)
    model=scaffold()
    if sys.argv[1]=="--check":
        print("parameters",sum(p.numel() for p in model.parameters()))
        print("fixture",ROOM["room"](.32,224,336)[0].shape)
    else:
        with open(sys.argv[1],"rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=DIGEST:
                raise ValueError("Wrong checkpoint")
        start=time.perf_counter()
        model.load_state_dict(load_file(sys.argv[1],device="cpu"),strict=True,assign=True)
        model.eval()
        seconds=time.perf_counter()-start
        results=[experiment(model,b) for b in [.48,-.48,0.]]
        print(json.dumps(dict(source=DIGEST,torch=torch.__version__,mapSeconds=seconds,rows=results),
                         allow_nan=False,indent=2))

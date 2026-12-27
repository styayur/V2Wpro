"""Two-view direction benchmark. No depth used, including in the controls."""
import json
import runpy
from pathlib import Path

import numpy as np

here=Path(__file__).resolve().parent
fixture=runpy.run_path(str(here/"register-room.py"))
view,landmarks=fixture["view"],fixture["landmarks"]
bearing=runpy.run_path(str(here.parent/"tools/register-rgbd.py"))["bearing"]


def test(dx,rich):
    cue=landmarks(view(0,rich),view(dx,rich),direction_only=True)
    row=dict(baselineM=dx,textured=rich,status=cue["status"])
    if cue["status"]=="DIRECTION_ONLY":
        assert cue["metric"]=="UNKNOWN" and "pairs" not in cue and dx!=0
        def angle(cosine):
            return float(np.degrees(np.arccos(np.clip(cosine,-1.,1.))))
        row.update(directionErrorDeg=angle(cue["axis"][0]*np.sign(dx)),
                   rotationErrorDeg=angle((np.trace(cue["rotation"])-1)*.5),
                   inliers=cue["inliers"])
    return row


def controls():
    blank=(np.zeros((320,480),np.uint8),np.ones((320,480)),np.array([370,370,239.5,159.5]))
    K=blank[2]
    x,y=np.meshgrid(np.arange(40,440,50),np.arange(30,290,27))
    p=np.stack([x.ravel(),y.ravel()],axis=1).astype(float)
    a=.08
    rotate=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]])
    results=dict(blank=landmarks(blank,blank,direction_only=True)["status"],
                 stationary=test(0,True)["status"])
    for name,q in [("plane",p+[18.,-2.]),("rotation",(p-K[2:])@rotate+K[2:])]:
        results[name]=(bearing(p,q,K,K) or {"status":"UNKNOWN"})["status"]
    assert set(results.values())=={"UNKNOWN"}
    return results


if __name__=="__main__":
    rows=[test(dx,rich) for rich in (False,True) for dx in (.12,.48,-.48)]
    print(json.dumps(dict(rows=rows,controls=controls()),indent=2,allow_nan=False))

"""Offline correspondence proposal for two local colour + inferred depth frames.
The reference camera defines a design frame. Scale remains unknown.
"""
from pathlib import Path
import json
import sys
import cv2
import numpy as np


def load(photo,packet):
    from PIL import Image,ImageOps
    if Path(packet).stat().st_size>24000000:
        raise ValueError("depth size")
    q=json.loads(Path(packet).read_text("utf8"))
    w,h=q["width"],q["height"]
    if q["origin"]!="inferred" or min(w,h)<16 or w*h>1048576:
        raise ValueError("frame")
    with Image.open(photo) as raw:
        if raw.width*raw.height>16777216:
            raise ValueError("photo size")
        image=ImageOps.exif_transpose(raw).convert("L")
        if abs(image.width*h-image.height*w)>max(image.size):
            raise ValueError("aspect mismatch")
        pixels=np.array(image.resize((w,h),Image.Resampling.LANCZOS))
    z=np.array(q["depth"],float).reshape(h,w)
    if "confidence" in q:
        weights=np.array(q["confidence"],float).reshape(h,w)
        z[~np.isfinite(weights)|(weights<=0)|(weights>1)]=0.
    return pixels,z,np.array([q["fx"],q["fy"],q["cx"],q["cy"]],float)


def landmarks(reference,current):
    cv2.setNumThreads(1)
    unknown=lambda why:dict(status="UNKNOWN",reason=why,pairs=[])
    sift=cv2.SIFT_create(nfeatures=1200,contrastThreshold=.015)
    features=[]
    for image,z,K in [reference,current]:
        if image.shape!=z.shape or min(K[:2])<=0 or not np.isfinite(K).all():
            raise ValueError("intrinsics")
        keypoints,features_for_frame=sift.detectAndCompute(image,None)
        if len(keypoints)<6:
            return unknown("texture")
        features.append((np.array([k.pt for k in keypoints]),features_for_frame))
    def nearest(a,b):
        return {s.queryIdx:s.trainIdx for s,t in cv2.BFMatcher().knnMatch(a,b,k=2)
                if s.distance<.76*t.distance}
    ab=nearest(features[0][1],features[1][1])
    ba=nearest(features[1][1],features[0][1])
    matches=[(i,j) for i,j in ab.items() if ba.get(j)==i]
    if len(matches)<6:
        return unknown("few reciprocal features")
    def lift(indices,k,view):
        _,z,K=view
        pixels=features[k][0][indices]
        x,y=np.rint(pixels).astype(int).T
        x=np.clip(x,1,z.shape[1]-2)
        y=np.clip(y,1,z.shape[0]-2)
        d=z[y,x]
        good=np.isfinite(d)&(d>1e-4)&(d<1e5)
        # Do not lift a keypoint lying across a foreground/background edge.
        for j,i in [(0,1),(0,-1),(1,0),(-1,0)]:
            good&=np.abs(z[y+j,x+i]-d)<.06*d
        uv=(pixels-K[2:])/K[:2]
        return np.column_stack([uv,np.ones(len(uv))])*d[:,None],good
    ids=np.array(matches)
    a,sa=lift(ids[:,0],0,reference)
    b,sb=lift(ids[:,1],1,current)
    a,b=a[sa&sb],b[sa&sb]
    if len(a)<6:return unknown("depth edges")
    def fit(ids):
        x,y=b[ids],a[ids]
        u,s,vt=np.linalg.svd((x-x.mean(0)).T@(y-y.mean(0)))
        if s[1]<=max(1e-8,s[0]*.0001):return None
        R=u@np.diag([1.,1.,np.linalg.det(u@vt)])@vt
        return R,y.mean(0)-x.mean(0)@R
    def consistent(x,frame):
        _,depth,K=frame
        valid=x[:,2]>1e-4
        p=np.rint(x[:,:2]/np.maximum(x[:,2:],1e-4)*K[:2]+K[2:])
        u,v=p.T
        valid&=(u>=0)&(u<depth.shape[1])&(v>=0)&(v<depth.shape[0])
        d=depth[v[valid].astype(int),u[valid].astype(int)]
        valid[valid]=np.abs(d-x[valid,2])<.03*d
        return valid
    def inliers(model):
        R,t=model
        predicted=b@R+t
        residual=np.linalg.norm(predicted-a,axis=1)
        subset=residual<.05
        subset&=consistent(predicted,reference)&consistent((a-t)@R.T,current)
        return np.flatnonzero(subset),residual
    best=None
    rng=np.random.default_rng(8131)
    for _ in range(384):
        model=fit(rng.choice(len(a),3,replace=False))
        if model is None:continue
        ids,res=inliers(model)
        if len(ids)<max(6,len(a)//2+1):continue
        score=(len(ids),-np.mean(res[ids]**2))
        if best is None or score>best[0]:best=(score,ids)
    if best is None:return unknown("no supported rigid pose")
    model=fit(best[1])
    if model is None:return unknown("collinear")
    ids,res=inliers(model)
    if len(ids)<max(6,len(a)//2+1):return unknown("unstable")
    # Select up to 24 geometrically distinct anchors with wide spatial support.
    kept=[ids[np.argmin(res[ids])]]
    while len(kept)<min(len(ids),24):
        d=np.min(np.linalg.norm(b[ids,None,:]-b[kept][None,:,:],axis=2),axis=1)
        if np.max(d)<.02:break
        kept.append(ids[np.argmax(d)])
    if len(kept)<6:return unknown("insufficient spread")
    rh=np.array([1.,-1.,-1.])
    return dict(status="INFERRED",metric="UNKNOWN",reciprocal=len(matches),supported=len(a),
                inliers=len(ids),rms=float(np.sqrt(np.mean(res[ids]**2))),
                pairs=[dict(local=(b[i]*rh).tolist(),world=(a[i]*rh).tolist()) for i in kept])


if __name__=="__main__":
    if len(sys.argv)!=5:
        sys.exit("register-rgbd.py ref.jpg ref.depth.json next.jpg next.depth.json")
    print(json.dumps(landmarks(load(*sys.argv[1:3]),load(*sys.argv[3:5])),allow_nan=False))

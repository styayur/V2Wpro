"""Offline correspondence proposal for two local colour + inferred depth frames.
The reference camera defines a design frame. Scale remains unknown.
"""
from pathlib import Path
import hashlib
import json
import sys
import cv2
import numpy as np


def digest(path,limit=24000000):
    if not Path(path).is_file() or Path(path).stat().st_size>limit:
        raise ValueError("input size")
    with open(path,"rb") as data:
        return hashlib.file_digest(data,"sha256").hexdigest()


def load(photo,packet):
    from PIL import Image,ImageOps
    if Path(packet).stat().st_size>24000000:
        raise ValueError("depth size")
    q=json.loads(Path(packet).read_text("utf8"))
    if "sha256" in q and q["sha256"]!=digest(photo,64000000):
        raise ValueError("image mismatch")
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


def bearing(source,target,Ks,Kt):
    """An optional direction cue. No scale or 3D identity is returned."""
    try:
        return _bearing(source,target,Ks,Kt)
    except cv2.error:
        # OpenCV's polynomial solver may reject exact planar degeneracy.
        return None


def _bearing(source,target,Ks,Kt):
    if len(source)<16:return None
    a=(source-Ks[2:])/Ks[:2]
    b=(target-Kt[2:])/Kt[:2]
    threshold=1.25/min(*Ks[:2],*Kt[:2])
    if np.median(np.linalg.norm(a-b,axis=1))<4*threshold:return None
    cv2.setRNGSeed(8131)
    E,mask=cv2.findEssentialMat(a,b,np.eye(3),method=cv2.RANSAC,prob=.999,threshold=threshold)
    if E is None or E.shape!=(3,3) or mask is None:return None
    good=mask.ravel()>0
    if int(good.sum())<max(16,len(source)*.65):return None
    # A plane or near-pure rotation can explain these pixels without a
    # reliable baseline. Retain no bearing unless there is additional evidence.
    _,flat=cv2.findHomography(a[good],b[good],cv2.RANSAC,threshold*1.5)
    if flat is None or float(flat.mean())>.90:return None
    count,R,t,ok=cv2.recoverPose(E,a,b,np.eye(3),mask=mask.copy())
    if count<max(16,.8*good.sum()):return None
    idx=ok.ravel()>0
    rays=np.column_stack([a[idx],np.ones(count)])@R.T
    if not np.all(rays[:,2]>0):return None
    residual=np.linalg.norm(rays[:,:2]/rays[:,2:]-b[idx],axis=1)
    if np.median(residual)<4*threshold:return None
    axes=np.diag([1.,-1.,-1.])
    return dict(status="DIRECTION_ONLY",metric="UNKNOWN",inliers=count,
                axis=(axes@t[:,0]).tolist(),rotation=(axes@R@axes).tolist())


def optical_pose(x,y,K,held):
    # Reject a flat calibration target before fitting the pose.
    singular=np.linalg.svd(x[~held]-x[~held].mean(0),compute_uv=False)
    if singular[2]<.035*singular[0]:return None
    pixels=y[:,:2]/y[:,2:]*K[:2]+K[2:]
    intrinsics=np.array([[K[0],0,K[2]],[0,K[1],K[3]],[0,0,1]],dtype=float)
    cv2.setRNGSeed(8131)
    ok,r,t,inliers=cv2.solvePnPRansac(x[~held],pixels[~held],intrinsics,None,
        iterationsCount=300,reprojectionError=1.25,confidence=.999,flags=cv2.SOLVEPNP_EPNP)
    if not ok or inliers is None or len(inliers)<max(14,.6*(~held).sum()):return None
    R=cv2.Rodrigues(r)[0].T
    projected=x@R+t.ravel()
    if not np.isfinite(projected).all() or np.any(projected[:,2]<=0):return None
    error=np.linalg.norm(projected[:,:2]/projected[:,2:]*K[:2]+K[2:]-pixels,axis=1)
    if (error[held]<1.25).mean()<.7:return None
    return R,t.ravel(),projected[:,2]/y[:,2],error


def reciprocal_scale(a,b,ka,kb):
    """Fit pose before scale. Each PnP sees depth from just one camera.
    Compare optical depths on a held-out partition and reject inconsistent
    baselines. The result is relative to the reference, never metric.
    """
    if len(a)<30:return None
    held=np.arange(len(a))%4==0

    try:
        forward,reverse=optical_pose(a,b,kb,held),optical_pose(b,a,ka,held)
    except (cv2.error,np.linalg.LinAlgError):
        return None
    if forward is None or reverse is None:return None
    R,t,ratio,err=forward
    Q,u,inverse,back=reverse
    agreed=(err<=1.25)&(back<=1.25)
    if (agreed&~held).sum()<14:return None
    scale=np.median(np.r_[ratio[agreed&~held],1/inverse[agreed&~held]])
    if not .85<=scale<=1.15:return None
    valid=agreed&(np.abs(ratio/scale-1)<.03)&(np.abs(inverse*scale-1)<.03)
    if valid[held].mean()<.7:return None
    ref_depth=np.median(a[:,2])
    closure=np.linalg.norm(t@Q+scale*u)
    angle=np.arccos(np.clip((np.trace(R@Q)-1)/2,-1,1))
    if np.linalg.norm(t)<.01*ref_depth or closure>.005*ref_depth or angle>np.radians(.35):
        return None
    return float(scale),dict(method="reciprocal-pnp/1",depthScale=float(scale),
        heldOut=int(held.sum()),verified=int(valid[held].sum()),rotationClosure=float(angle),
        translationClosure=float(closure/ref_depth))


def scale_fold(a,b,ka,kb,depth,pixels,held):
    """Try two relative scales supported by a measured sensor-space seam.

    Do not partition by image centre or metric pose. A candidate cut requires
    a coherent depth jump across rays AND a compensating change in optical
    scale. A wall edge alone has no corresponding ratio change. A broad,
    unsupported transition must not be extrapolated to every pixel.
    """
    if min(held.sum(),(~held).sum())<16:return None
    try:
        forward=optical_pose(a,b,kb,held)
    except (cv2.error,np.linalg.LinAlgError):
        return None
    if forward is None:return None
    R,t,ratio,err=forward
    ref_depth=np.median(a[:,2])
    if np.linalg.norm(t)<.01*ref_depth:return None
    training=~held&(err<=1.25)
    log_ratio=np.log(ratio)
    candidates=[]
    valid=np.isfinite(depth)&(depth>1e-4)&(depth<1e5)
    logs=np.log(np.where(valid,depth,1.))
    for axis in (0,1):
        layers=logs.T if axis==0 else logs
        available=valid.T if axis==0 else valid
        jumps=np.diff(layers,axis=0)
        visible=available[1:]&available[:-1]
        # Every sampled ray counts in the denominator, including holes.
        support=(visible&(np.abs(jumps)>.04)).mean(axis=1)
        for index in np.argsort(-support)[:8]:
            if support[index]<.55:break
            cut=int(index+1)
            on_right=pixels[:,axis]>=cut
            groups=[training&~on_right,training&on_right]
            # Feature density varies strongly by surface. Require broad
            # coverage along the seam instead of a fixed share of features.
            if min(mask.sum() for mask in groups)<18:continue
            bins=pixels[:,1-axis]*4//depth.shape[axis]
            if any(len(np.unique(bins[mask]))<3 for mask in groups):continue
            left,right=[np.median(log_ratio[mask]) for mask in groups]
            if abs(left-right)<.05:continue
            scales=np.exp([left,right])
            if min(scales)<.85 or max(scales)>1.15:continue
            seam=np.mean(visible[index]&(np.abs(jumps[index]+right-left)<.03))
            if seam<.55:continue
            # Equal region weight prevents a richly textured foreground
            # from concealing a contradictory scale on a sparse facade.
            def cost(l,r):
                return .5*sum(np.minimum(.03,np.abs(log_ratio[mask]-c)).mean()
                              for mask,c in zip(groups,(l,r)))
            baseline=min(cost(left,left),cost(right,right))
            loss=cost(left,right)
            if baseline<.003 or loss>=.5*baseline:continue
            candidates.append((loss,axis,cut,scales,on_right,seam,baseline))
    if not candidates:return None
    candidates.sort(key=lambda v:v[0])
    loss,axis,cut,scales,side,seam,baseline=candidates[0]
    if any(v[0]<loss+.001 and (axis!=v[1] or abs(cut-v[2])>2) for v in candidates[1:]):
        return None
    factors=scales[side.astype(int)]
    corrected=b*factors[:,None]
    try:
        reverse=optical_pose(corrected,a,ka,held)
    except (cv2.error,np.linalg.LinAlgError):
        return None
    if reverse is None:return None
    Q,u,inverse,back=reverse
    closure=np.linalg.norm(t@Q+u)/ref_depth
    angle=np.arccos(np.clip((np.trace(R@Q)-1)/2,-1,1))
    if closure>.005 or angle>np.radians(.35):return None
    agreed=(err<=1.25)&(back<=1.25)&(np.abs(ratio/factors-1)<.03)&(np.abs(inverse-1)<.03)
    return dict(axis=axis,cut=cut,scales=scales,seam=seam,angle=angle,closure=closure,
                baseline=baseline,loss=loss,agreed=agreed&held)


def local_scale(a,b,ka,kb,depth):
    if len(a)<64:return None
    pixels=np.rint(b[:,:2]/b[:,2:]*kb[:2]+kb[2:]).astype(int)
    # Each ray votes once, against a model learned from the other blocks.
    # Keep duplicate descriptors from one pixel in the same partition.
    split=(pixels[:,0]//8+3*(pixels[:,1]//8))%4
    rows=[]
    for k in range(4):
        fit=scale_fold(a,b,ka,kb,depth,pixels,split==k)
        if fit is None:return False if rows else None
        rows.append(fit)
    axis,cut=rows[0]["axis"],rows[0]["cut"]
    if any(r["axis"]!=axis or r["cut"]!=cut for r in rows):return False
    scales=np.array([r["scales"] for r in rows])
    if (np.ptp(np.log(scales),axis=0)>.01).any():return False
    scales=np.median(scales,axis=0)
    side=pixels[:,axis]>=cut
    agreed=np.logical_or.reduce([r["agreed"] for r in rows])
    regions=[]
    for mask,scale in zip((~side,side),scales):
        if mask.sum()<8 or agreed[mask].mean()<.7:return False
        regions.append(dict(scale=float(scale),heldOut=int(mask.sum()),verified=int(agreed[mask].sum())))
    aligned=depth.astype(float,copy=True)
    target=aligned.T if axis==0 else aligned
    target[:cut]*=scales[0]
    target[cut:]*=scales[1]
    mean=lambda key:float(np.mean([r[key] for r in rows]))
    return b*scales[side.astype(int),None],aligned,dict(method="local-pnp/1",axis="xy"[axis],cut=cut,
        regions=regions,folds=4,seamSupport=float(min(r["seam"] for r in rows)),
        rotationClosure=float(max(r["angle"] for r in rows)),
        translationClosure=float(max(r["closure"] for r in rows)),
        globalLoss=mean("baseline"),localLoss=mean("loss"))


def landmarks(reference,current,*,direction_only=False,research_scale=False,align_depth=True,align_regions=True):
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
    ii,jj=np.array(matches).T
    cue=bearing(features[1][0][jj],features[0][0][ii],current[2],reference[2])
    if direction_only:
        return cue or unknown("ambiguous bearing")
    if cue:
        unknown=lambda why:dict(status="UNKNOWN",reason=why,pairs=[],bearing=cue)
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
    extra={}
    if align_depth and not research_scale:
        estimate=reciprocal_scale(a,b,reference[2],current[2])
        local=local_scale(a,b,reference[2],current[2],current[1]) if align_regions else None
        if local is False:return unknown("inconsistent regional depth")
        if local is not None:
            b,aligned,extra=local
            current=(current[0],aligned,current[2])
        elif estimate is not None and abs(estimate[0]-1.)>=.01:
            scale,extra=estimate
            # Keep pairs and the full depth check in a single design frame.
            # Do not touch the user's packet or the reference camera.
            current=(current[0],current[1]*scale,current[2])
            b=b*scale
    def fit(ids):
        x,y=b[ids],a[ids]
        u,s,vt=np.linalg.svd((x-x.mean(0)).T@(y-y.mean(0)))
        if s[1]<=max(1e-8,s[0]*.0001):return None
        R=u@np.diag([1.,1.,np.linalg.det(u@vt)])@vt
        # Negative control for the scale experiment. Never enabled by the CLI.
        if research_scale:
            scale=np.sum(((x-x.mean(0))@R)*(y-y.mean(0)))/np.sum((x-x.mean(0))**2)
            if not .85<=scale<=1.15:return None
            return R,y.mean(0)-scale*x.mean(0)@R,scale
        return R,y.mean(0)-x.mean(0)@R,1.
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
        R,t,scale=model
        predicted=scale*b@R+t
        residual=np.linalg.norm(predicted-a,axis=1)
        subset=residual<.05
        subset&=consistent(predicted,reference)&consistent((a-t)@R.T/scale,current)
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
    return dict(status="INFERRED",metric="UNKNOWN",**extra,**(dict(relativeDepth=model[2]) if research_scale else {}),reciprocal=len(matches),supported=len(a),
                inliers=len(ids),rms=float(np.sqrt(np.mean(res[ids]**2))),
                pairs=[dict(local=(b[i]*model[2]*rh).tolist(),world=(a[i]*rh).tolist()) for i in kept])


if __name__=="__main__":
    if len(sys.argv)!=5:
        sys.exit("register-rgbd.py ref.jpg ref.depth.json next.jpg next.depth.json")
    ref,other=digest(sys.argv[2]),digest(sys.argv[4])
    result=landmarks(load(*sys.argv[1:3]),load(*sys.argv[3:5]))
    if ref!=digest(sys.argv[2]) or other!=digest(sys.argv[4]):
        raise ValueError("changed depth")
    print(json.dumps(dict(reference=ref,current=other,**result),allow_nan=False))

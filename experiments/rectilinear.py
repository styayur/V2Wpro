# SPDX-License-Identifier: MIT
"""An opt-in orientation prior for calibrated views close to *the same*
three architectural axes. Unknown or inconsistent line evidence abstains.
"""
import cv2
import numpy as np
from scipy.optimize import least_squares


def axes(frame):
    image,_,K=frame
    lines,*_=cv2.createLineSegmentDetector().detect(image)
    if lines is None:return None
    seg=lines.astype(float).reshape(-1,2,2)
    size=np.linalg.norm(seg[:,1]-seg[:,0],axis=1)
    ids=np.argsort(-size)[:150]
    ids=ids[size[ids]>=max(16,.04*np.hypot(*image.shape))]
    if len(ids)<10:return None
    size=size[ids]
    rays=np.concatenate([(seg[ids]-K[2:])/K[:2],np.ones((len(ids),2,1))],axis=2)
    normals=np.cross(rays[:,0],rays[:,1])
    normals/=np.linalg.norm(normals,axis=1,keepdims=True)
    centre=rays.mean(1)
    centre/=np.linalg.norm(centre,axis=1,keepdims=True)

    def incidence(x):
        rotation=cv2.Rodrigues(x)[0]
        # Project each candidate direction onto the viewing sphere at
        # the segment midpoint. Normalize even near a vanishing point.
        tangent=np.sqrt(np.maximum(.02,1-(centre@rotation)**2))
        return (normals@rotation)/tangent*size[:,None]

    def residual(w):
        e=incidence(w)
        return e[np.arange(len(e)),np.argmin(abs(e),axis=1)]

    x=np.zeros(3)
    for limit in (2.,.5,.25):
        fit=least_squares(residual,x,loss='cauchy',f_scale=limit,max_nfev=35)
        x=fit.x
    e=np.abs(incidence(x))
    use=e.min(1)<1
    bins=np.bincount(e.argmin(1)[use],minlength=3)
    support=size[use].sum()/size.sum()
    # Reject singular or ambiguous assignments. No orientation prior is
    # inferred from a facade with two directions and no third family.
    if np.linalg.norm(x)>np.radians(12) or bins.min()<3 or support<.7:return None
    if np.linalg.cond(fit.jac)>30:return None
    return cv2.Rodrigues(x)[0],dict(lines=int(len(e)),votes=bins.tolist(),supportedLength=float(support))


def collect(first,second,tracks,stats):
    left,right=axes(first),axes(second)
    if left is None or right is None:return None
    R=left[0]@right[0].T
    stats.update(architecture=[left[1],right[1]],rotationDeg=float(np.degrees(np.linalg.norm(cv2.Rodrigues(R)[0]))))
    image,z,k=second
    K=np.array([[k[0],0,k[2]],[0,k[1],k[3]],[0,0,1.]])
    H=K@R@np.linalg.inv(K)
    def warp(a):
        return cv2.warpPerspective(a,H,z.shape[::-1])
    y,x=np.indices(z.shape)
    factor=R[2,0]*(x-k[2])/k[0]+R[2,1]*(y-k[3])/k[1]+R[2,2]
    direct=tracks(first,second)
    extra=tracks(first,(warp(image),warp(z*factor),k))
    observations=[]
    seen=set()
    for match,virtual in [(direct,False),(extra,True)]:
        if match is None:continue
        A,B,p,q,f=match
        if virtual:
            original=B@R
            q=original[:,:2]/np.maximum(1.e-8,original[:,2:])*k[:2]+k[2:]
        for i,(u,v) in enumerate(np.rint(q).astype(int)):
            if not (0<u<z.shape[1]-1 and 0<v<z.shape[0]-1):continue
            depth=z[v,u]
            if not np.isfinite(depth) or not 1e-4<depth<1e5:continue
            if any(not abs(z[v+j,u+l]-depth)<.065*depth for l,j in ((0,1),(0,-1),(1,0),(-1,0))):continue
            # Count the original and compensated LK passes at most once
            # per source or destination cell, in original pixel coordinates.
            keys={(camera,*np.floor(point/3)) for camera,point in enumerate((p[i],q[i]))}
            if seen&keys:continue
            seen.update(keys)
            # Read the original optical Z. The interpolated buffer only
            # proposes correspondences and never supplies a measurement.
            b=np.r_[(q[i]-k[2:])/k[:2],1.]*depth
            if (R@b)[2]>1e-4:observations.append((A[i],R@b,p[i],q[i]))
    if not observations:return None
    return (*map(np.stack,zip(*observations)),f),R

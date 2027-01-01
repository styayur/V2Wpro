# SPDX-License-Identifier: MIT
"""Image and depth support for competing sparse registration hypotheses.

Use only observations outside held track neighbourhoods. The input
calibration must already describe the supplied rectified images.
"""
import cv2
import numpy as np
from scipy.optimize import least_squares


def reservoir(frame,held):
    image,z,K=frame
    h,w=image.shape
    allowed=np.isfinite(z)&(z>1e-4)&(z<1e5)
    for u,v in np.rint(held).astype(int):
        allowed[max(0,v-11):v+12,max(0,u-11):u+12]=False
    step=max(3,int(np.sqrt(w*h/800)))
    y,x=np.mgrid[2:h-2:step,2:w-2:step]
    i=allowed[y,x]
    y,x=y[i],x[i]
    rays=np.column_stack(((x-K[2])/K[0],(y-K[3])/K[1],np.ones(len(x))))
    smooth=cv2.GaussianBlur(image.astype(float),(5,5),1.25)
    return rays*z[y,x,None],smooth[y,x],smooth,z,K,allowed


def residuals(source,destination,R,t,s):
    """Transform destination to source using s R q + t. Two bounded
    residuals per ray, including unsupported, occluded and missing rays.
    """
    xyz,intensity,*_=source
    _,_,image,z,K,allowed=destination
    h,w=z.shape
    pt=(xyz-t)@R/s
    uv=pt[:,:2]/np.maximum(pt[:,2:],1e-6)*K[:2]+K[2:]
    u,v=np.floor(np.clip(uv,-1,max(w,h))).astype(int).T
    valid=(pt[:,2]>1e-4)&(u>=0)&(u<w-1)&(v>=0)&(v<h-1)
    u=np.clip(u,0,w-2)
    v=np.clip(v,0,h-2)
    for dx,dy in ((0,0),(1,0),(0,1),(1,1)):
        valid&=allowed[v+dy,u+dx]
    # Do not sample withheld intensities or depths, even on an iteration
    # that changes the projected cell. Unsupported probes have fixed cost.
    out=np.full((len(xyz),2),2.)
    u,v=u[valid],v[valid]
    x,y=uv[valid].T
    a,b=x-u,y-v
    def sample(A):
        return ((1-a)*A[v,u]+a*A[v,u+1])*(1-b)+((1-a)*A[v+1,u]+a*A[v+1,u+1])*b
    out[valid,0]=(sample(image)-intensity[valid])/12
    out[valid,1]=np.log(sample(z)/pt[valid,2])/.065
    return np.clip(out,-3.,3.)


def support(first,second,p,q):
    a,b=reservoir(first,p),reservoir(second,q)
    if min(len(a[0]),len(b[0]))<60:return None
    def measure(R,t,s):
        return np.vstack((residuals(a,b,R,t,s),residuals(b,a,R.T,-R.T@t/s,1./s)))
    return measure


def refine(unpack,sparse,starts,dense):
    # Weight sampled rays independently of resolution. The signal should
    # discriminate a repeated floor pattern without dominating the camera
    # solve when there are hundreds of well distributed sparse tracks.
    def choose(x):
        e=dense(*unpack(x))
        return np.log1p(e**2).mean()+.25*np.minimum(4.,sparse(x)**2).mean()
    x=min(starts,key=choose)
    def objective(v):
        return np.r_[sparse(v),dense(*unpack(v)).ravel()]
    fit=least_squares(objective,x,loss='cauchy',max_nfev=30)
    return min([x,fit.x],key=choose)


def prefer_simple(unpack,sparse,dense,free,translation):
    """A complexity penalty for the nested, zero-rotation explanation.
    Spatially autocorrelated probes contribute as many groups as tracks,
    never thousands of independent observations. This is a model-choice
    heuristic. Its value is not a posterior probability.
    """
    n=len(sparse(free))//6
    def cost(x):
        optical=np.log1p(sparse(x)**2).sum()
        image=np.log1p(dense(*unpack(x))**2).mean()
        return 2*(optical+n*image)
    return cost(translation)<=cost(free)+3*np.log(n)

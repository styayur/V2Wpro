# SPDX-License-Identifier: MIT
"""Cross-fitted registration of two calibrated inferred depth frames.

Consumes only grey images, optical depths and intrinsics. All metrics are
relative to the reference packet. A constrained parallel-camera study and
an unconstrained rotation study are kept separate.
"""
import cv2
import numpy as np
from scipy.optimize import least_squares

length=lambda a: np.linalg.norm(a,axis=-1)
project=lambda P: P[:,:2]/np.maximum(P[:,2:],1e-6)

def tracks(first,second):
    im1,z1,k1=first
    im2,z2,k2=second
    if im1.shape!=im2.shape: return None
    def match(a,b):
        return {p.queryIdx:p.trainIdx for p,q in cv2.BFMatcher().knnMatch(a,b,k=2)
                if p.distance<.78*q.distance}
    detector=cv2.SIFT_create(nfeatures=1600,contrastThreshold=.009)
    (a,da),(b,db)=[detector.detectAndCompute(im,None) for im in (im1,im2)]
    if min(len(a),len(b))<8:return None
    ab,ba=match(da,db),match(db,da)
    ids=[(i,j) for i,j in ab.items() if ba.get(j)==i]
    if len(ids)<8:return None
    p=np.float32([a[i].pt for i,j in ids])
    q=np.float32([b[j].pt for i,j in ids])
    opts=dict(winSize=(13,13),maxLevel=0,flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
    y,ok,_=cv2.calcOpticalFlowPyrLK(im1,im2,p,q.copy(),**opts)
    x,back,_=cv2.calcOpticalFlowPyrLK(im2,im1,y,p.copy(),**opts)
    cycle=length(x-p)
    valid=(ok.ravel()>0)&(back.ravel()>0)&(length(y-q)<3)&(cycle<.75)
    # One observation per source or destination 3 px cell. Multiple SIFT
    # orientations at the same point cannot independently support a fit.
    seen=set()
    for i in np.argsort(cycle):
        if not valid[i]:continue
        keys={(k,*np.floor(point[i]/3)) for k,point in enumerate((p,y))}
        if seen&keys:valid[i]=False
        else:seen.update(keys)
    def rays(uv,z,K):
        h,w=z.shape
        i,j=np.rint(uv).astype(int).T
        valid[:]&=(i>0)&(i<w-1)&(j>0)&(j<h-1)
        i,j=np.clip(i,1,w-2),np.clip(j,1,h-2)
        depth=z[j,i].astype(float)
        valid[:]&=np.isfinite(depth)&(depth>1e-4)&(depth<1e5)
        for dx,dy in ((0,1),(0,-1),(1,0),(-1,0)):
            valid[:]&=np.abs(z[j+dy,i+dx]-depth)<.065*depth
        return np.column_stack(((uv-K[2:])/K[:2],np.ones(len(uv))))*depth[:,None]
    A=rays(p,z1,k1);B=rays(y,z2,k2)
    return A[valid],B[valid],p[valid],y[valid],np.mean([*k1[:2],*k2[:2]])


def translate(X,Y,f):
    """Solve X = R Y + t with R fixed to I. Fit t in X coordinates
    using only X depths and the other camera's bearings."""
    a,b=project(X),project(Y)
    d=(a-b)*X[:,2:]
    i,j=np.triu_indices(len(X),1)
    if len(i)>600:
        keep=np.random.default_rng(42).choice(len(i),600,replace=False)
        i,j=i[keep],j[keep]
    diff=b[i]-b[j]
    dz=np.sum((d[j]-d[i])*diff,axis=1)/np.maximum(np.sum(diff**2,axis=1),1e-8)
    xy=.5*(d[i]+d[j]+(b[i]+b[j])*dz[:,None])
    trials=np.column_stack((xy,dz))
    err=length(trials[:,None,:2]-trials[:,None,2:]*b-d)*f/X[:,2]
    scale=.65+.06*length(a-b)*f
    best=trials[(1/(1+(err/scale)**2)).sum(1).argmax()]
    def residual(t):
        return ((t[:2]-t[2]*b-d)*f/(X[:,2]*scale)[:,None]).ravel()
    return np.eye(3),least_squares(residual,best,loss='cauchy',max_nfev=40).x


def free(X,Y,f):
    """Robust one-sided optical PnP. The reverse fit is independent."""
    cv2.setRNGSeed(8131)
    camera=np.diag([f,f,1.])
    ok,r,t,ids=cv2.solvePnPRansac(X,f*project(Y),camera,None,
        iterationsCount=700,reprojectionError=3.,confidence=.999,flags=cv2.SOLVEPNP_AP3P)
    if not ok or ids is None or len(ids)<8:return None
    def residual(v):
        R=cv2.Rodrigues(v[:3])[0]
        return ((project(X@R.T+v[3:])-project(Y))*f).ravel()
    sol=least_squares(residual,np.r_[r.ravel(),t.ravel()],loss='cauchy',f_scale=1.5,max_nfev=40)
    R=cv2.Rodrigues(sol.x[:3])[0]
    return R.T,-R.T@sol.x[3:]


def residuals(A,B,f,R,t,scale):
    a,b=project(A),project(B)
    r=np.column_stack((b,np.ones(len(b))))@R.T
    rotated=project(r)
    parallax=length(a-rotated)*f
    pred=B@R.T*scale+t
    inv=(A-t)@R
    qa=(project(pred)-a)*f
    qb=(project(inv)-b)*f
    # Sampson-like residual in pixels, independent of either observed depth.
    flow=t[:2]-rotated*t[2]
    epi=np.sum((a-rotated)*flow[:,::-1]*[1.,-1.],axis=1)*f/np.maximum(1e-8,length(flow))
    depth_error=length(pred-A)/(.5*(A[:,2]+B[:,2]*scale))
    return qa,qb,epi,depth_error,parallax


def joint(A,B,f,parallel,multistart=False,dense=None,choices=None):
    fit=translate if parallel else free
    forward=fit(A,B,f)
    reverse=fit(B,A,f)
    if forward is None or reverse is None:return None
    R,t=forward
    Q,u=reverse
    s=np.median(((A-t)@R)[:,2]/B[:,2])
    if not .75<s<1.3:return None
    closure=length(t+s*R@u)/np.median(A[:,2])
    angle=np.degrees(np.arccos(np.clip((np.trace(R@Q)-1)/2,-1,1)))
    def unpack(x):
        return (np.eye(3) if parallel else cv2.Rodrigues(x[4:])[0],x[:3],np.exp(x[3]))
    def loss(x):
        qa,qb,epi,e,parallax=residuals(A,B,f,*unpack(x))
        # A fractional depth perturbation transfers to pixel uncertainty
        # proportional to angular parallax. Keep a subpixel noise floor.
        sigma=(.6+.055*parallax)[:,None]
        return np.column_stack((qa/sigma,qb/sigma,epi/.65,e/.035)).ravel()
    initial=np.r_[.5*(t-s*R@u),np.log(s)]
    if not parallel:initial=np.r_[initial,cv2.Rodrigues(R)[0].ravel()]
    starts=[initial]
    if multistart:
        # Only training observations vote. The rotation is free for every
        # start, including the initializer from the nested translation fit.
        coarse=joint(A,B,f,True)
        if coarse:
            starts.append(np.r_[coarse[1],np.log(coarse[2]),np.zeros(3)])
        starts.extend([np.r_[t,np.log(s),cv2.Rodrigues(R)[0].ravel()],
                       np.r_[-s*Q.T@u,np.log(s),-cv2.Rodrigues(Q)[0].ravel()]])
    fits=[least_squares(loss,x,loss='cauchy',max_nfev=60) for x in starts]
    # A bounded score prevents a few coherent repeated corners from pulling
    # an entire pose towards the neighbouring grid square.
    score=lambda fit:np.minimum(9.,loss(fit.x)**2).mean()
    x=min(fits,key=score).x
    if dense is not None:
        from surface import refine, prefer_simple
        x=refine(unpack,loss,[fit.x for fit in fits],dense)
        if choices is not None and coarse:
            candidate=np.r_[coarse[1],np.log(coarse[2]),np.zeros(3)]
            simpler=prefer_simple(unpack,loss,dense,x,candidate)
            if simpler:x=candidate
            choices.append(simpler)
    return (*unpack(x),closure,angle)


def reconcile(A,B,R,t,s):
    # Two uncertain depths on fixed measured rays, with a Gaussian prior
    # on each optical depth. Solve the 2x2 normal equations independently.
    p=A/A[:,2:]
    q=(B/B[:,2:])@R.T
    prior=.05**2
    aa=(p*p).sum(1)+prior
    bb=(q*q).sum(1)+prior
    ab=-(p*q).sum(1)
    a=p@t+prior*A[:,2]
    b=-q@t+prior*B[:,2]*s
    den=aa*bb-ab*ab
    return p*((bb*a-ab*b)/den)[:,None],(B/B[:,2:])*((aa*b-ab*a)/den)[:,None]


def solve(first,second,parallel=False,*,multistart=False,surface=False,fields=None,check_motion=False,adaptive=False,rectilinear=False):
    if parallel and (multistart or surface or adaptive):raise ValueError('parallel and free options conflict')
    if adaptive:surface=True
    if surface:multistart=True
    choices=[] if adaptive else None
    stats={}
    def reject(reason):return dict(status='UNKNOWN',reason=reason,pairs=[],diagnostics=stats)
    if rectilinear:
        if parallel or surface or multistart:raise ValueError('conflicting orientations')
        from rectilinear import collect
        prior=collect(first,second,tracks,stats)
        if prior is None:return reject('unconfirmed architectural axes')
        match,orientation=prior
        parallel=check_motion=True
    else:
        match=tracks(first,second)
    if match is None:return reject('few reciprocal tracks')
    A,B,p,q,f=match
    n=len(A)
    stats['tracks']=n
    if n<16:return reject('sparse support')
    if np.median(length(project(A)-project(B)))*f<4:return reject('weak motion')
    if np.std(np.log(A[:,2]))<.05 or np.std(np.log(B[:,2]))<.05:return reject('weak depth variation')
    # Spatial blocks prevent repeated observations at one corner from
    # entering different folds. Every track votes on an unseen model.
    block=np.floor(p/8).astype(int)
    _,ids=np.unique(block,axis=0,return_inverse=True)
    if np.max(ids)<12:return reject('few independent blocks')
    valid=np.zeros(n,bool)
    qa_out=np.empty_like(A);qb_out=np.empty_like(B)
    fits=[];errors=[]
    for k in range(4):
        held=ids%4==k
        if min(held.sum(),(~held).sum())<3:return reject('fold size')
        dense=None
        if surface and n<100:
            from surface import support
            dense=support(first,second,p[held],q[held])
            if dense is None:return reject('few independent surface probes')
        pose=joint(A[~held],B[~held],f,parallel,multistart,dense,choices)
        if pose is None:return reject('no optical pose')
        fits.append(pose)
        R,t,s,closure,angle=pose
        a,b=A[held],B[held]
        ea,eb,epi,e,parallax=residuals(a,b,f,R,t,s)
        error=np.maximum(length(ea),length(eb))
        good=(e<=.05)&(np.abs(epi)<=1.25)&(error<np.minimum(6.,1.5+.10*parallax))&(parallax>=2)
        x,y=reconcile(a,b,R,t,s)
        good&=(length(x-a)/a[:,2]<.08)&(length(y-b*s)/(b[:,2]*s)<.08)
        valid[held]=good
        qa_out[held]=x;qb_out[held]=y
        errors.extend(zip(error,abs(epi),e,parallax))
    if surface:stats['imageRefined']=n<100
    if adaptive:stats['parallelFolds']=int(sum(choices))
    center=np.median([t for R,t,*_ in fits],axis=0)
    scale=np.median([s for _,_,s,*_ in fits])
    depth=np.median(A[:,2])
    rot=np.median([cv2.Rodrigues(R)[0].ravel() for R,*_ in fits],axis=0)
    stats.update(support=int(valid.sum()),supportRatio=float(valid.mean()),
        medianPixels=float(np.median(errors,axis=0)[0]),medianEpipolar=float(np.median(errors,axis=0)[1]),
        medianRelative3D=float(np.median(errors,axis=0)[2]),medianParallax=float(np.median(errors,axis=0)[3]),
        maxClosure=float(max(row[3] for row in fits)),maxAngle=float(max(row[4] for row in fits)),
        translationSpread=float(max(length(t-center) for R,t,*_ in fits)/depth),
        rotationSpread=float(np.degrees(max(length(cv2.Rodrigues(R)[0].ravel()-rot) for R,*_ in fits))),
        scaleSpread=float(np.ptp(np.log([row[2] for row in fits]))))
    if valid.sum()<12 or valid.mean()<.5:return reject('held overlap')
    if not .85<=scale<=1.15 or stats['scaleSpread']>.04:return reject('scale disagreement')
    if stats['maxClosure']>.015 or stats['maxAngle']>1.2:return reject('reciprocal closure')
    if stats['translationSpread']>.008 or stats['rotationSpread']>.5:return reject('fold disagreement')
    if length(center)<.01*depth or stats['medianParallax']<4:return reject('insufficient parallax')
    if stats['medianEpipolar']>.8:return reject('epipolar disagreement')
    for pixels,frame in [(p,first),(q,second)]:
        extent=np.ptp(pixels[valid],axis=0)/frame[0].shape[::-1]
        if min(extent)<.2 or max(extent)<.45:return reject('poor spatial coverage')
    if (multistart or check_motion) and n>=100:
        # A large coherent independently moving region invalidates a
        # single-camera explanation, even when the background has a majority.
        M=cv2.Rodrigues(rot)[0]
        residual=length(project((A-center)@M)-project(B))*f
        for ii in range(2):
            for jj in range(2):
                part=(p[:,0]>=first[0].shape[1]/2)==bool(ii)
                part&=(p[:,1]>=first[0].shape[0]/2)==bool(jj)
                if part.sum()>=24 and np.median(residual[part])>8:
                    return reject('regional optical conflict')
    ids=np.flatnonzero(valid)
    kept=[ids[0]]
    while len(kept)<min(24,len(ids)):
        d=np.min(length(A[ids,None,:]-A[kept][None,:,:]),axis=1)
        if d.max()<.02:break
        kept.append(ids[d.argmax()])
    if len(kept)<6:return reject('poor anchor spread')
    rh=np.array([1.,-1.,-1.])
    if rectilinear:qb_out=qb_out@orientation
    pairs=[dict(local=(qb_out[i]*rh).tolist(),world=(qa_out[i]*rh).tolist()) for i in kept]
    if fields is not None and n>=100 and not rectilinear:
        field=local_depth(A,B,q,f,block,fits,scale,second[1],stats)
        if field is not None:fields.append(field)
    return dict(status='INFERRED',metric='UNKNOWN',inliers=int(valid.sum()),pairs=pairs,
                diagnostics=stats,relativeScale=float(scale))


def local_depth(A,B,q,f,block,fits,scale,observed,stats):
    """Interpolate scale only where held tracks support a local correction.
    Distances include two image coordinates and measured log optical depth,
    separating foreground and background even at the same image location.
    """
    from scipy.spatial import cKDTree
    _,fold=np.unique(block,axis=0,return_inverse=True)
    def features(uv,z):
        return np.column_stack((uv/40.,np.log(z)/.14))
    F=features(q,B[:,2])
    def predictor(indices,labels):
        tree=cKDTree(F[indices])
        values=labels[indices]
        def predict(points):
            d,i=tree.query(points,k=min(24,len(values)),workers=1)
            w=np.exp(-.5*d*d)
            # A zero prior pulls unsupported locations to the global fit.
            return np.clip(np.sum(w*values[i],axis=1)/(w.sum(1)+.5),-.075,.075)
        return predict
    before=[];after=[]
    sampled=np.zeros(len(A),bool)
    targets=np.zeros(len(A))
    for k,(R,t,s,*_) in enumerate(fits):
        held=fold%4==k
        ea,eb,epi,_,parallax=residuals(A,B,f,R,t,s)
        ratio=((A-t)@R)[:,2]/(s*B[:,2])
        good=(ratio>.88)&(ratio<1.12)&(abs(epi)<1.25)
        good&=np.maximum(length(ea),length(eb))<np.minimum(6.,1.5+.1*parallax)
        test=held&good
        train=~held&good
        if min(train.sum(),test.sum())<12:return None
        correction=np.log(np.maximum(ratio,1e-6))
        model=predictor(train,correction)
        before.extend(abs(correction[test]))
        after.extend(abs(correction[test]-model(F[test])))
        sampled|=test
        targets[test]=correction[test]+np.log(s/scale)
    score=lambda e:float(np.minimum(.08,e).mean())
    stats.update(rawLogError=score(before),localLogError=score(after))
    # The hold-out loss and upper tail must both improve. Never alter holes.
    if score(after)>=.8*score(before) or np.quantile(after,.9)>=np.quantile(before,.9):return None
    model=predictor(sampled,targets)
    field=observed.astype(float,copy=True)*scale
    valid=np.isfinite(observed)&(observed>1e-4)&(observed<1e5)
    for j in range(0,len(observed),20):
        y,x=np.nonzero(valid[j:j+20])
        if not len(x):continue
        y+=j
        field[y,x]*=np.exp(model(features(np.column_stack((x,y)),observed[y,x])))
    return field


def half_packet(packet):
    """Alternative geometry sampling. Keep a footprint only if all four
    contributing depths agree. Pixel centres, intrinsics and confidence
    refer to this new grid. This does not alter the fitted camera pose.
    """
    h,w=packet['height'],packet['width']
    if min(h,w)<32:raise ValueError('small depth packet')
    def blocks(values):
        x=np.asarray(values,dtype=float).reshape(h,w)[:h//2*2,:w//2*2]
        return x.reshape(h//2,2,w//2,2).transpose(0,2,1,3).reshape(h//2,w//2,4)
    z=blocks(packet['depth'])
    valid=(np.min(z,axis=2)>1e-4)&(np.max(z,axis=2)<1e5)
    valid&=np.ptp(z,axis=2)<=.06*np.min(z,axis=2)
    small=dict(packet,height=h//2,width=w//2,fx=packet['fx']/2,fy=packet['fy']/2,
               cx=(packet['cx']-.5)/2,cy=(packet['cy']-.5)/2)
    if 'confidence' in packet:
        c=blocks(packet['confidence'])
        valid&=(np.min(c,axis=2)>0)&(np.max(c,axis=2)<=1)
        small['confidence']=np.where(valid,c.min(axis=2),0).ravel().tolist()
    small['depth']=np.where(valid,z.mean(axis=2),0).ravel().tolist()
    return small

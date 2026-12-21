"""Opt-in experiment on a side-by-side scan. Never called at project load."""
import os
os.environ["OPENCV_IO_MAX_IMAGE_PIXELS"] = "4000000"
import hashlib
import json
import pathlib
import sys
import time

import cv2 as cv
import numpy as np


def recover(path):
    start = time.perf_counter()
    if path.stat().st_size > 8_000_000:
        raise ValueError("scan byte limit")
    data = path.read_bytes()
    img = cv.imdecode(np.frombuffer(data, np.uint8), cv.IMREAD_GRAYSCALE)
    if img is None or img.size > 4_000_000 or img.shape[1] % 2:
        raise ValueError("expected even-width stereo pair")
    left, right = np.hsplit(img, 2)
    h, w = left.shape
    cv.setNumThreads(1)
    cv.setRNGSeed(8131)
    detector = cv.SIFT_create(nfeatures=3000)
    (a, da), (b, db) = [detector.detectAndCompute(x, None) for x in (left, right)]
    if min(len(a), len(b)) < 20:
        raise ValueError("low texture")
    def pairs(u, v):
        return {m.queryIdx: m.trainIdx for m, n in cv.BFMatcher().knnMatch(u, v, k=2)
                if m.distance < 0.72 * n.distance}
    reverse = pairs(db, da)
    matches = [(a[i].pt, b[j].pt) for i, j in pairs(da, db).items() if reverse.get(j) == i]
    if len(matches) < 20:
        raise ValueError("insufficient reciprocal matches")
    x, y = np.array(matches).transpose(1, 0, 2)
    # Identical, centered pinholes are a prior, not a camera calibration.
    K = np.array([[w, 0., w/2], [0., w, h/2], [0., 0., 1.]])
    E, mask = cv.findEssentialMat(x, y, K, method=cv.RANSAC, prob=.999, threshold=1., maxIters=3000)
    if E is None or E.shape != (3, 3):
        raise ValueError("degenerate epipolar model")
    keep = mask.ravel() != 0
    x, y = x[keep], y[keep]
    R1, R2, t = cv.decomposeEssentialMat(E)
    A = K @ np.eye(3, 4)
    def pose(R, t):
        B = K @ np.column_stack([R, t])
        q = cv.triangulatePoints(A, B, x.T, y.T)
        finite = abs(q[3]) > 1e-9
        q = q[:, finite] / q[3, finite]
        p, r = A @ q, B @ q
        mask = (p[2] > 0) & (r[2] > 0)
        # Use the angle between world-space rays, independent of camera rotation.
        v = q[:3]
        u = v + R.T @ t
        parallax = np.degrees(np.arctan2(np.linalg.norm(np.cross(u.T, v.T), axis=1), (u*v).sum(0)))
        mask &= parallax > .25
        err = np.stack([np.linalg.norm((z[:2]/z[2]).T-obs[finite], axis=1)
                        for z, obs in [(p, x), (r, y)]])
        mask &= err.max(0) < 2
        return int(mask.sum()), R, t, v[:, mask].T, err[:, mask], parallax[mask]
    count, R, t, pts, err, angle = max((pose(Q, d) for Q in (R1, R2) for d in (t, -t)), key=lambda r:r[0])
    if count < max(20, .4*len(x)):
        raise ValueError("insufficient positive depth and angular support")
    return dict(status="EXPERIMENTAL", source=path.name, sha256=hashlib.sha256(data).hexdigest(),
                opencv=cv.__version__, numpy=np.__version__, views=2, registered=2, reciprocal=len(matches),
                inliers=len(x), points=count, scale=None, units="baseline", intrinsics="assumed",
                K=K.tolist(), R=R.tolist(), t=t.ravel().tolist(), rmsPx=float(np.sqrt(np.mean(err**2))),
                medianParallaxDeg=float(np.median(angle)), elapsedMs=(time.perf_counter()-start)*1000,
                xyz=pts.round(6).tolist())


if __name__ == "__main__":
    result = recover(pathlib.Path(sys.argv[1]))
    pathlib.Path(sys.argv[2]).write_text(json.dumps(result, allow_nan=False, indent=2)+"\n")
    print({k:v for k,v in result.items() if k not in ("xyz","K","R","t")})

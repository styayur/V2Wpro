# SPDX-License-Identifier: MIT
"""Offline integration test with an analytic room. No learned model."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import cv2
import numpy as np
from PIL import Image

here=Path(__file__).resolve().parent
frame=runpy.run_path(str(here/'coast-registration.py'))['frame']
export=runpy.run_path(str(here/'import-overlap.py'))['export']


def packet(folder,name,dx,turn=None):
    if turn is None:
        image,z,(fx,fy,cx,cy)=frame(dx)
    else:
        renderer=runpy.run_path(str(here/'metric-room.py'))['room_rgb']
        rgb,z,_=renderer(dx,orientation=cv2.Rodrigues(np.asarray(turn,float))[0])
        image=(255*rgb.astype(np.float32).mean(axis=-1)).astype(np.uint8)
        fx,fy,cx,cy=370.,370.,239.5,159.5
    photo=folder/(name+'.png')
    depth=folder/(name+'.depth.json')
    Image.fromarray(image).save(photo)
    y,x=np.indices(z.shape)
    gain=1+.05*np.sin((x-100*dx)/86)*np.cos(y/51)+.025*np.sin(.05*x+dx)
    values=dict(width=z.shape[1],height=z.shape[0],origin='inferred',
                backend='analytic room with simulated continuous depth bias',
                fx=fx,fy=fy,cx=cx,cy=cy,depth=(z*gain).ravel().tolist(),
                sha256=hashlib.sha256(photo.read_bytes()).hexdigest())
    depth.write_text(json.dumps(values,allow_nan=False),encoding='utf8')
    return photo,depth


def check(browser,sample_dir=None):
    with tempfile.TemporaryDirectory() as folder:
        if sample_dir is not None:
            sample_dir.mkdir(parents=True,exist_ok=False)
            folder=sample_dir
        folder=Path(folder)
        first=packet(folder,'a',0.)
        other=packet(folder,'b',-.48)
        output=folder/'proposal'
        rejected=export(*first,*first,output)
        assert rejected['status']=='UNKNOWN' and not output.exists()
        try:
            export(*first,other[0],first[1],output)
        except ValueError as exc:
            assert 'image mismatch' in str(exc)
        else:
            raise AssertionError('did not detect the wrong image')
        assert not output.exists()
        accepted=export(*first,*other,output,local=True)
        assert accepted['status']=='INFERRED' and accepted['metric']=='UNKNOWN'
        assert accepted['links'] and accepted['editable'] and accepted['local']
        print(json.dumps(dict(analytic=accepted,stationary=rejected['reason']),allow_nan=False))
        origin=packet(folder,'front',0.,[0,0,0])
        no_baseline=packet(folder,'pivot',0.,[.025,.05,-.014])
        moved=packet(folder,'turn',.48,[.025,.05,-.014])
        turned=folder/'turn-proposal'
        refused=export(*origin,*no_baseline,turned,rectilinear=True)
        assert refused['status']=='UNKNOWN' and not turned.exists()
        aligned=export(*origin,*moved,turned,rectilinear=True)
        assert aligned['status']=='INFERRED' and aligned['metric']=='UNKNOWN',aligned
        assert aligned['links'] and aligned['editable'] and not aligned['local']
        print(json.dumps(dict(turn=aligned,pivot=refused['reason']),allow_nan=False))
        if browser:
            subprocess.run(['node',here/'overlap-check.mjs',output,browser],check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser',help='Path to a local Chromium or Chrome for a headless editor check')
    parser.add_argument('--sample-dir',type=Path,help='Keep the analytic example in this new directory')
    check(**vars(parser.parse_args()))

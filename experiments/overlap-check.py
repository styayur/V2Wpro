# SPDX-License-Identifier: MIT
"""Offline integration test with an analytic room. No learned model."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import numpy as np
from PIL import Image

here=Path(__file__).resolve().parent
frame=runpy.run_path(str(here/'coast-registration.py'))['frame']
export=runpy.run_path(str(here/'import-overlap.py'))['export']


def packet(folder,name,dx):
    image,z,(fx,fy,cx,cy)=frame(dx)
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
        if browser:
            subprocess.run(['node',here/'overlap-check.mjs',output,browser],check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser',help='Path to a local Chromium or Chrome for a headless editor check')
    parser.add_argument('--sample-dir',type=Path,help='Keep the analytic example in this new directory')
    check(**vars(parser.parse_args()))

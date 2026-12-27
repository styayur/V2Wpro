"""Write two local test pairs, an occluding room and a low-texture rejection."""
from pathlib import Path
import hashlib
import json
import runpy
import sys
import numpy as np
from PIL import Image

view=runpy.run_path(str(Path(__file__).with_name("register-room.py")))["view"]
target=Path(sys.argv[1])
target.mkdir(exist_ok=True)
for tag,dx,rich in (("ref",0,True),("right",.48,True),("left",-.48,True),("weak",.48,False)):
    image,z,K=view(dx,rich)
    file=target/(tag+".png")
    Image.fromarray(image).save(file)
    packet=dict(backend="analytic test",sha256=hashlib.sha256(file.read_bytes()).hexdigest(),
                origin="inferred",width=z.shape[1],height=z.shape[0],
                fx=K[0],fy=K[1],cx=K[2],cy=K[3],depth=np.round(z,6).ravel().tolist())
    (target/(tag+".depth.json")).write_text(json.dumps(packet,allow_nan=False),"utf8")

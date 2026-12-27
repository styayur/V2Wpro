"""Probe ConceptGraphs' batch association rule on colliding identities."""
import ast
import hashlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import torch

code=Path(sys.argv[1],"conceptgraph/slam/streamlined_mapping.py").read_bytes()
if hashlib.sha256(code).hexdigest()!='049a1f0251b023a91ce5e317a4a86eb6df0b92277e050ca39827cea73dfcb716':
    raise ValueError("Expected ConceptGraphs 93277a02 streamlined_mapping.py")
node=next(n for n in ast.parse(code).body if isinstance(n,ast.FunctionDef) and n.name=="compute_match_batch")
env=dict(torch=torch)
exec(compile(ast.Module(body=[node],type_ignores=[]),"streamlined_mapping.py","exec"),env)
torch.set_num_threads(1)
cfg=SimpleNamespace(match_method="sim_sum",sim_threshold=1.2,phys_bias=0.)
cases={
    "separate":([[.88,.1],[.1,.87]],[[.9,.1],[.15,.95]]),
    "crossing":([[.68,.7],[.71,.65]],[[.8,.8],[.8,.8]]),
    "same observation twice":([[.92,.2],[.9,.25]],[[.85,.1],[.87,.1]]),
    "ambiguous":([[.8,.8],[.8,.8]],[[.85,.85],[.85,.85]]),
    "unseen":([[0.,.1],[.1,.1]],[[.9,.1],[.1,.9]])}
rows=[]
for case,(a,b) in cases.items():
    match=env["compute_match_batch"](cfg,torch.tensor(a),torch.tensor(b))
    rows.append(dict(case=case,assign=match.tolist(),multiple=bool((match.sum(0)>1).any())))
print(json.dumps(dict(scope="compute_match_batch only, synthetic spatial and visual scores",
    commit="93277a02bd89171f8121e84203121cf7af9ebb5d",config=vars(cfg),rows=rows),indent=2))

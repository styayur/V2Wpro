"""Image-level class presence only. Local, optional research comparison."""
import hashlib
import json
from pathlib import Path
import sys
import time

import numpy as np
import onnxruntime as ort
from PIL import Image,ImageOps
from tokenizers import Tokenizer

# Freeze the contrast sets before running the retrospective card benchmark.
# Both signals are independent of location and cannot place an object.
pairs={
    "hall":("buildings, houses and rooftops","uninhabited natural terrain"),
    "channel":("a winding river or a stream between two banks","landscape, lake or sea without a river"),
    "grove":("a forest or a group of trees","bare terrain without trees"),
    "rock":("exposed rock, cliffs or boulders","flat earth, grass or water")
}
prefixes=["a photograph of ","an aerial view of ","a landscape showing "]
pins={
    "preprocessor_config.json":"6f638fb9401a6d6296feff533ee7efe657b787c49f954f82f5906b36ef2a1b1f",
    "tokenizer.json":"f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd",
    "text_model_quantized.onnx":"73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
    "vision_model_quantized.onnx":"583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299"
}
root=Path(__file__).resolve().parent.parent
source=Path(sys.argv[1])
def digest(file):
    with file.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()
for name,pin in pins.items():
    if digest(source/name)!=pin:
        raise ValueError("Unexpected file "+name)
opts=ort.SessionOptions()
opts.intra_op_num_threads=2
opts.inter_op_num_threads=1
def session(model):
    return ort.InferenceSession(str(source/(model+"_model_quantized.onnx")),opts,
                                providers=["CPUExecutionProvider"])
def unit(x):
    return x/np.maximum(1.e-8,np.linalg.norm(x,axis=-1,keepdims=True))

start=time.perf_counter()
tokenizer=Tokenizer.from_file(str(source/"tokenizer.json"))
if hasattr(tokenizer,"compile"):
    tokenizer=tokenizer.compile()
text=session("text")
vision=session("vision")
loaded=time.perf_counter()
sentences=[prefix+label for alternatives in pairs.values() for label in alternatives for prefix in prefixes]
encoded=[tokenizer.encode(s).ids for s in sentences]
assert all(2<len(v)<78 and v[0]==49406 and v[-1]==49407 for v in encoded)
ids=np.full((len(encoded),max(map(len,encoded))),49407,dtype=np.int64)
mask=np.zeros_like(ids)
for i,row in enumerate(encoded):
    ids[i,:len(row)]=row
    mask[i,:len(row)]=1
args=dict(input_ids=ids,attention_mask=mask)
vectors=text.run(["text_embeds"],{i.name:args[i.name] for i in text.get_inputs()})[0]
keys=unit(unit(vectors).reshape(len(pairs),2,len(prefixes),-1).mean(axis=2))
text_done=time.perf_counter()
params=json.loads((source/"preprocessor_config.json").read_text("utf8"))

def predict(file):
    with Image.open(file) as raw:
        if raw.width*raw.height>16777216:raise ValueError("image size")
        im=ImageOps.exif_transpose(raw).convert("RGB")
        w,h=im.size
        w,h=int(w*224/min(w,h)),int(h*224/min(w,h))
        x,y=(w-224)//2,(h-224)//2
        crop=im.resize((w,h),Image.Resampling.BICUBIC).crop((x,y,x+224,y+224))
    values=np.array(crop,np.float32)/255
    values=(values-params["image_mean"])/params["image_std"]
    image=vision.run(["image_embeds"],{"pixel_values":values.transpose(2,0,1)[None].astype(np.float32)})[0]
    cosine=keys@unit(image[0])
    return {key:float(yes-no) for key,(yes,no) in zip(pairs,cosine)}

labels=json.loads((root/"examples/spatial/holdout.json").read_text("utf8"))
images=[s for s in labels if s.get("present")]
scores={}
for sample in images:
    file=root/sample["input"]
    if digest(file)!=sample["sha256"]:raise ValueError("card identity")
    scores[sample["id"]]=predict(file)
finished=time.perf_counter()
baseline=json.loads(Path(sys.argv[2]).read_text("utf8"))
old={s["id"]:{a["key"]:a for a in s["presence"]} for s in baseline["rows"] if s.get("presence")}
rows=[]
for s in images:
    for key,truth in s["present"].items():
        prior=old[s["id"]][key]
        assert prior["truth"]==truth
        rows.append(dict(id=s["id"],split=s["split"],key=key,truth=truth,prior=prior["predicted"],margin=scores[s["id"]][key]))
def summarize(rows,choose):
    positive=[r for r in rows if choose(r)]
    correct=sum(r["truth"] for r in positive)
    return dict(n=len(rows),precision=[correct,len(positive)],recall=[correct,sum(r["truth"] for r in rows)])
def group(rows):
    return dict(prior=summarize(rows,lambda r:r["prior"]),argmax=summarize(rows,lambda r:r["margin"]>0),
                margin01=summarize(rows,lambda r:r["margin"]>.01))
print(json.dumps(dict(scope="retrospective presence on existing labeled pairs only, no localization",
  source="Xenova/clip-vit-base-patch32@6b7c523703ae26e39be4b03774966f8571c7f523",ort=ort.__version__,
  images=len(images),modelBytes=sum((source/n).stat().st_size for n in pins),loadSeconds=loaded-start,
  textSeconds=text_done-loaded,visionAndDecodeSeconds=finished-text_done,
  bySplit={s:group([r for r in rows if r["split"]==s]) for s in sorted({r["split"] for r in rows})},
  all=group(rows),byKey={k:group([r for r in rows if r["key"]==k]) for k in pairs},rows=rows),
  indent=2,allow_nan=False))

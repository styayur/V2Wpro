"""Optional offline research adapter. Run with a local MoGe checkout and checkpoint."""
import argparse
import hashlib
import json
from pathlib import Path
import time

import numpy as np
from PIL import Image, ImageOps
import torch
from moge.model.v2 import MoGeModel


def main():
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint", type=Path)
    p.add_argument("image", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--tokens", type=int, default=1200)
    args = p.parse_args()
    if not 200 <= args.tokens <= 2500:
        p.error("Use 200 to 2500 tokens")
    with Image.open(args.image) as raw:
        if raw.width * raw.height > 16777216:
            p.error("Image exceeds input budget")
        image = ImageOps.exif_transpose(raw).convert("RGB")
        image.thumbnail((512, 512))
    pixels = torch.from_numpy(np.array(image, dtype=np.float32)).permute(2, 0, 1) / 255.
    torch.set_num_threads(min(torch.get_num_threads(), 6))
    t = time.perf_counter()
    model = MoGeModel.from_pretrained(str(args.checkpoint)).eval().cpu()
    ready = time.perf_counter()
    with torch.inference_mode():
        result = model.infer(pixels, num_tokens=args.tokens, use_fp16=False)
    elapsed = time.perf_counter() - ready
    K = result["intrinsics"].numpy()
    z = result["depth"].numpy()
    mask = np.isfinite(z) & (z > 0)
    if "mask" in result:
        mask &= result["mask"].numpy().astype(bool)
    if not mask.any():
        raise ValueError("No valid depth")
    w, h = image.size
    packet = dict(backend="MoGe-2", width=w, height=h, origin="inferred",
                  file=args.image.name, sha256=hashlib.sha256(args.image.read_bytes()).hexdigest(),
                  fx=float(K[0, 0]*w), fy=float(K[1, 1]*h),
                  cx=float(K[0, 2]*w-.5), cy=float(K[1, 2]*h-.5),
                  depth=np.where(mask, z, 0).ravel().tolist())
    with args.output.open("x", encoding="utf8") as f:
        json.dump(packet, f, allow_nan=False, separators=(",", ":"))
    print(json.dumps(dict(loadSeconds=ready-t, inferSeconds=elapsed, pixels=w*h,
                          valid=int(mask.sum()), tokens=args.tokens,
                          medianEstimate=float(np.median(z[mask])), torch=torch.__version__)))


if __name__ == "__main__":
    main()

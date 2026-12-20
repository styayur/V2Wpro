"""Stage a pinned Alpha subdirectory without running code from the archive."""
from pathlib import Path, PurePosixPath
from hashlib import sha256
from zipfile import ZipFile
import json
import re
import sys
from urllib.request import urlopen

def require(ok):
    if not ok:
        raise ValueError("Preview source, path or stable manifest mismatch")

site = Path("dist")
file, expected, source = sys.argv[1:]
require(re.fullmatch(r"[a-f0-9]{64}", expected) and re.fullmatch(r"[a-f0-9]{40}", source))
require(sha256(Path(file).read_bytes()).hexdigest() == expected)
stable = (site / "build-manifest.json").read_bytes()
url = "https://styayur.github.io/V2Wpro/build-manifest.json?v=" + json.loads(stable)["commit"]
require(urlopen(url, timeout=45).read() == stable)
out = site / "preview" / "toposemantics"
out.mkdir(parents=True, exist_ok=False)
with ZipFile(file) as z:
    require(sum(i.file_size for i in z.infolist()) < 256 * 1024 * 1024)
    require(len(set(z.namelist())) == len(z.namelist()))
    manifest = z.read("build-manifest.json")
    data = json.loads(manifest)
    require(data["version"] == "0.10.0-alpha.1" and data["commit"] == source)
    for name, digest in data["files"].items():
        require(re.fullmatch(r"[a-zA-Z0-9_. /-]+", name) and not name.startswith("/"))
        require(PurePosixPath(name).as_posix() == name and ".." not in name.split("/"))
        content = z.read(name)
        require(sha256(content).hexdigest() == digest)
        target = out / name
        require(target.resolve().is_relative_to(out.resolve()))
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as stream:
            stream.write(content)
    (out / "build-manifest.json").write_bytes(manifest)
require((out / "index.html").is_file())

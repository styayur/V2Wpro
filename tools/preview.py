"""Stage a pinned preview subdirectory without running code from the archive."""
from pathlib import Path, PurePosixPath
from hashlib import sha256
from zipfile import ZipFile
import json
import re
import sys
from urllib.request import urlopen
from http.client import IncompleteRead

def require(ok):
    if not ok:
        raise ValueError("Preview source, path or stable manifest mismatch")

site = Path("dist")
file, expected, source, *versions = sys.argv[1:]
require(len(versions) <= 1)
version = versions[0] if versions else "0.10.0-alpha.1"
require(version in {"0.10.0-alpha.1", "0.10.0-alpha.2", "0.10.0-alpha.3", "0.10.0-beta.1", "0.10.0-rc.1"})
require(re.fullmatch(r"[a-f0-9]{64}", expected) and re.fullmatch(r"[a-f0-9]{40}", source))
require(sha256(Path(file).read_bytes()).hexdigest() == expected)
stable = (site / "build-manifest.json").read_bytes()
url = "https://styayur.github.io/V2Wpro/build-manifest.json?v=" + json.loads(stable)["commit"]
# A workflow-only maintenance commit changes the stamp. Require an exact
# file map, verify the deployed Stable manifest pin and retain its original
# bytes. Refuse any change, addition or omission in the root application.
for attempt in range(3):
    try:
        with urlopen(url, timeout=45) as response:
            live = response.read()
        break
    except (OSError, IncompleteRead):
        if attempt == 2:
            raise
if live != stable:
    require(sha256(live).hexdigest() == "b969022d3abcea39b1fc198189c4b6f991763f30ba3dc6b9af1c1c4ba55a19d3")
    rebuilt = json.loads(stable)
    rebuilt["commit"] = json.loads(live)["commit"]
    require(rebuilt == json.loads(live))
    (site / "build-manifest.json").write_bytes(live)
for name, digest in json.loads(live)["files"].items():
    target = (site / name).resolve()
    require(target.is_relative_to(site.resolve()) and sha256(target.read_bytes()).hexdigest() == digest)
slot = {"0.10.0-alpha.3": "spatial-cognition", "0.10.0-beta.1": "convergence", "0.10.0-rc.1": "convergence-rc"}.get(version, "toposemantics")
out = site / "preview" / slot
out.mkdir(parents=True, exist_ok=False)
with ZipFile(file) as z:
    require(sum(i.file_size for i in z.infolist()) < 256 * 1024 * 1024)
    require(len(set(z.namelist())) == len(z.namelist()))
    manifest = z.read("build-manifest.json")
    data = json.loads(manifest)
    require(data["version"] == version and data["commit"] == source)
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

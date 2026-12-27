"""Build a new Pages tree from a verified root and four immutable previews and the previous stable release."""
import argparse
from hashlib import sha256
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
from zipfile import ZipFile

# Version, folder, Git revision, offline archive digest, site manifest digest.
PREVIOUS = ("0.10.0", "convergence-stable", "ecaf48fe345df6ff258a4e9492bb9b301c014081",
            "77a2510b94b05c13c1a7ed412542bd7181c18438a06787b47afa99089d7b7de6",
            "0fbe75fb24410054aeea753ece7a009315f73578b0fae7bcd6cb824028ddeceb")
PINS = [
    PREVIOUS,
    ("0.10.0-alpha.2", "toposemantics", "675247ae861ab7319582db4929cadd015a6b6ef1",
     "1b8b17eb7f4d8e37aee2cfdc03f99801851b2493a6f8f19df35826f7b75906c3",
     "41ebb2ffa3ce06b522cc18e8826e5211b2b6a212afb7ed5147115a50578512cc"),
    ("0.10.0-alpha.3", "spatial-cognition", "c88a77a6ba26aec514ef5a8681cc3dd87b96747a",
     "c79046a56d59068564929b2279f1dad0e51a30ef4e32a0fcf5deeab7e49f1df2",
     "ca8be79af0eae1622aec10efd4d7c261199ca3f8db0e31d02d50141f669d0dce"),
    ("0.10.0-beta.1", "convergence", "30860ce0ca5cc7bf66341297130a50ea1e13a57f",
     "291003fb05d765c336ff887ff2a14c28f292ca48be04af3aab97aa7a0dd59c1d",
     "f21b1020c0090a6cbb4c6d941fe8300ab81dc119d98b565c681a15624c7b503f"),
    ("0.10.0-rc.1", "convergence-rc", "77ba47a9f5c0da75d0ed2611c6e33bb92132b39c",
     "597a7277445eece654f7f4be02a4cfa145786a02030b0e21aa29bf1b73467434",
     "758aaa6c70f3f46b9eb3623fbd5de9b665f4c65a3c613ff7be7270172ea93841"),
]
RECOVERY = ("0.9.1", "", "508e92edd41fd610b826201c77e24b2458c44d18",
            "cca3a99fa7d94aad5850f80f0229c4ceb5893f860855d7de4bd7930ad67a84df",
            "b969022d3abcea39b1fc198189c4b6f991763f30ba3dc6b9af1c1c4ba55a19d3")


def require(ok, item):
    if not ok:
        raise ValueError(f"Pages integrity check failed for {item}")


def materialize(dest, manifest, read, version, commit):
    data = json.loads(manifest)
    require(data["version"] == version and data["commit"] == commit, version)
    require({"index.html", "app.js", "terrain-worker.js"} <= data["files"].keys(), version)
    dest.mkdir(parents=True, exist_ok=False)
    for name, expected in data["files"].items():
        require(re.fullmatch(r"[a-zA-Z0-9_. /-]+", name) and not name.startswith("/"), name)
        require(PurePosixPath(name).as_posix() == name and ".." not in name.split("/"), name)
        target = dest / name
        require(target.resolve().is_relative_to(dest.resolve()), name)
        raw = read(name)
        require(sha256(raw).hexdigest() == expected, name)
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as stream:
            stream.write(raw)
    with (dest / "build-manifest.json").open("xb") as stream:
        stream.write(manifest)
    print(version, commit, len(data["files"]), sha256(manifest).hexdigest())


def restore(dest, pin, cache):
    version, _, commit, archive_hash, manifest_hash = pin
    name = f"V2Wpro-v{version}-offline.zip"
    archive = cache / name
    if not archive.exists():
        subprocess.run(["gh", "release", "download", "v" + version, "-p", name, "-D", cache], check=True)
    require(sha256(archive.read_bytes()).hexdigest() == archive_hash, name)
    with ZipFile(archive) as z:
        require(sum(i.file_size for i in z.infolist()) < 256 * 1024 * 1024, name)
        require(len(set(z.namelist())) == len(z.namelist()), name)
        manifest = z.read("build-manifest.json")
        require(sha256(manifest).hexdigest() == manifest_hash, version)
        materialize(dest, manifest, z.read, version, commit)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("destination", type=Path)
    parser.add_argument("--cache", type=Path, default=Path(".v2w/archives"))
    choose = parser.add_mutually_exclusive_group()
    choose.add_argument("--rollback-091", action="store_true")
    choose.add_argument("--rollback-010", action="store_true")
    args = parser.parse_args()
    root = args.destination
    if args.rollback_091:
        restore(root, RECOVERY, args.cache)
    elif args.rollback_010:
        restore(root, PREVIOUS, args.cache)
    else:
        site = Path("dist")
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
        version = json.loads(Path("package.json").read_bytes())["version"]
        materialize(root, (site / "build-manifest.json").read_bytes(),
                    lambda name: (site / name).read_bytes(), version, commit)
    for pin in PINS:
        restore(root / "preview" / pin[1], pin, args.cache)


if __name__ == "__main__":
    main()

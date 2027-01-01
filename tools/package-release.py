"""Build or verify seven V2Wpro assets from a stamped production tree.
Use a clean checkout. Pack the stream package with npm before running.
"""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import tarfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

if not __debug__:
    raise RuntimeError("Do not disable assertions")
action, site_name, out_name, *options = sys.argv[1:]
site, out = Path(site_name), Path(out_name)
version = json.loads(Path("package.json").read_bytes())["version"]
candidate = version == "0.10.0-rc.1"
stable = version == "0.10.0"
autogenesis = version == "0.13.0"
mnemosyne = version == "0.15.0"
cosmogenesis = version == "0.14.0" or mnemosyne
current = autogenesis or cosmogenesis
convergence = candidate or stable or current
tag = "v" + version
base = "V2Wpro-" + tag
revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
manifest = json.loads((site/"build-manifest.json").read_bytes())
assert manifest["commit"] == revision and manifest["version"] == version
files = manifest["files"]
assert len(files) >= 92 and "terrain-worker.js" in files
if current:
    assert {"APPLICATION-LICENSE.txt", "LICENSING.md", "licensing.json", "LICENSE"} <= files.keys()
    assert (site/"APPLICATION-LICENSE.txt").read_bytes() == Path("web/LICENSE").read_bytes()
    assert (site/"LICENSE").read_bytes() == Path("LICENSE").read_bytes()
    assert revision.encode() in (site/"app.js").read_bytes()
offline, source, worlds, evidence = [out / (base + "-" + suffix + ".zip")
                                    for suffix in ("offline", "source", "worlds-and-contracts", "evidence")]
stream = out/("v2w-stream-" + version + ".tgz")
assets = [offline, source, worlds, stream, evidence]
metadata = out/"release-manifest.json"
checks = out/"SHA256SUMS.txt"

def digest(file):
    return sha256(file.read_bytes()).hexdigest()

def add(archive, file, name=None):
    archive.writestr(ZipInfo(name or file.as_posix()), file.read_bytes(),
                     compress_type=ZIP_DEFLATED, compresslevel=8)

def record():
    return [{"name": a.name, "sha256": digest(a), "bytes": a.stat().st_size} for a in assets]

def checksums():
    return "".join(digest(a)+"  "+a.name+"\n" for a in [*assets, metadata]).encode()

def tree(archive, folder, prefix):
    paths = sorted(p for p in folder.rglob("*") if p.is_file())
    assert paths, folder
    for file in paths:
        assert not file.is_symlink()
        add(archive, file, prefix + "/" + file.relative_to(folder).as_posix())

def verify_soak(archive):
    soak = json.loads(archive.read("verification/soak/report.json"))
    assert soak["pass"] and not soak["errors"] and soak["manifest"]["files"] == files
    assert soak["verifiedMotionSeconds"] >= 28800 and soak["wallSeconds"] >= 28800
    assert soak["maxInterval"] < 120 and soak["edits"] >= 32
    samples = [json.loads(line) for line in archive.read("verification/soak/samples.jsonl").splitlines()]
    assert samples[0]["type"] == "start" and samples[-1]["type"] == "end"
    assert all(s["origin"] == soak["origin"] for s in samples)
    assert all(0 < s["interval"] < 120 for s in samples)
    assert abs(sum(s["interval"] for s in samples) - soak["wallSeconds"]) < .01
    assert all(a["utc"] < b["utc"] for a,b in zip(samples,samples[1:]))
    legs = [s for s in samples if s["type"] == "flight"]
    assert len(legs) == soak["intervals"] and all(0 < s["elapsed"] <= s["interval"] and s["distance"] > 0 for s in legs)
    assert sum(min(s["elapsed"],15) for s in legs) >= 28800
    if current:
        assert soak["manifest"] == manifest and not any(row["type"] == "impact" for row in samples)
        assert sum(row["type"] == "edit-undo-redo-export-reload-navigation" for row in samples) == soak["edits"]
        for row in samples:
            assert row["loaded"] - row["unloaded"] == row["tiles"] == 81 and row["near"] == 9
            assert row["peakBytes"] <= 48*1048576 and row["pooledBytes"] <= 2097152
            assert row["geometries"] <= 90 and row["heap"] < 256*1048576
        assert all(a["frames"] < b["frames"] and a["hits"] == b["hits"] for a,b in zip(samples,samples[1:]) if b["type"] == "flight")


for name, expected in files.items():
    assert (site/name).resolve().is_relative_to(site.resolve())
    assert digest(site/name) == expected, name

# A clean Git status can hide a mixed line ending in the npm pack input.
# Check the committed bytes independently of the candidate digest, both before
# packaging and after downloading. No extraction to the filesystem is needed.
snapshot = subprocess.check_output(["git", "-c", "core.autocrlf=false", "archive",
                                    "--format=zip", revision, "stream/"])
with ZipFile(BytesIO(snapshot)) as src, tarfile.open(stream) as archive:
    expected = {"package/" + n[len("stream/"):]: n for n in src.namelist()
                if n.startswith("stream/") and not n.endswith("/")}
    for member in archive:
        assert member.isfile() and member.name in expected, member.name
        original = expected.pop(member.name)
        assert member.size == src.getinfo(original).file_size, original
        assert archive.extractfile(member).read() == src.read(original), original
    assert not expected, list(expected)
    assert json.loads(src.read("stream/package.json"))["version"] == version

if action == "build":
    series, pr, run, proof, expected_stream, *bundles = options
    assert len(bundles) <= 1
    assert digest(stream) == expected_stream
    proof = Path(proof)
    assert not subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=no"])
    subprocess.run([sys.executable, "tools/offline.py", site, out], check=True)
    if bundles:
        # Host zlib versions can differ. Adopt the exact preview bytes only
        # after independently recreating and matching every unpacked member.
        with ZipFile(offline) as generated, ZipFile(bundles[0]) as staged:
            assert generated.namelist() == staged.namelist()
            for name in generated.namelist():
                assert generated.read(name) == staged.read(name), name
        offline.write_bytes(Path(bundles[0]).read_bytes())
    subprocess.run(["git","-c","core.autocrlf=false","archive","--format=zip",
                    "--prefix="+base+"/","-o",source,revision], check=True)
    with ZipFile(worlds, "w") as archive:
        for name in sorted(files):
            if name.startswith(("schema/","contracts/","examples/")) or name in ("LICENSE","worlds.json"):
                add(archive, site/name, name)
        if convergence or version in ('0.10.0-alpha.2','0.10.0-alpha.3','0.10.0-beta.1'):
            add(archive, Path("evidence/geogenesis/art/estuary-market.jpg"))
            add(archive, Path("tools/fusion-benchmark.js"))
            add(archive, Path("docs/fusion.md"))
    with ZipFile(evidence, "w") as archive:
        tree(archive, Path("evidence")/series, "evidence/"+series)
        guide = "sea-lanes.md" if cosmogenesis else "autogenesis.md" if autogenesis else series+".md"
        for name in ("manual.md", "manual.zh-CN.md", "release-"+version+".md", guide):
            add(archive, Path("docs")/name)
        add(archive, Path("LICENSE"))
        add(archive, site/"build-manifest.json", "build-manifest.json")
        if convergence:
            add(archive, Path('docs/sdk.md'))
        if current:
            add(archive, Path('docs/frontier-research.md'))
        if mnemosyne:
            add(archive, Path("docs/memory.md"))
            add(archive, Path("docs/tidal-repair.md"))
        tree(archive, proof, "verification")
    header = json.loads((proof/"combination.json").read_bytes())
    header.update(project="styayur/V2Wpro", tag=tag, commit=revision, pullRequest=int(pr), pagesRun=run,
                  siteManifestSha256=digest(site/"build-manifest.json"), siteFiles=len(files),
                  stream=version, assets=record())
    metadata.write_bytes((json.dumps(header, ensure_ascii=False, indent=2)+"\n").encode())
    checks.write_bytes(checksums())
elif action == "verify":
    expected_dir, = options
    for name in [*assets, metadata, checks]:
        assert digest(name) == digest(Path(expected_dir)/name.name), name
else:
    raise ValueError("build or verify")

assert len(list(out.iterdir())) == 7
assert checks.read_bytes() == checksums()
info = json.loads(metadata.read_bytes())
assert info["commit"] == revision and info["tag"] == tag and info["assets"] == record()
assert info["siteManifestSha256"] == digest(site/"build-manifest.json")
for file in [source, worlds, offline, evidence]:
    with ZipFile(file) as archive:
        assert archive.testzip() is None
        assert len(archive.namelist()) == len(set(archive.namelist()))
        print(file.name, len(archive.namelist()), "entries")
with ZipFile(source) as archive:
    assert archive.comment.decode() == revision
    if current:
        assert revision.encode() in archive.read(base+"/tools/source-commit.js")
    # Check every member, including binary assets, against a fresh archive
    # of the accepted Git tree. Do not trust a ZIP comment as provenance.
    original = subprocess.check_output(["git", "-c", "core.autocrlf=false", "archive",
                                        "--format=zip", "--prefix="+base+"/", revision])
    with ZipFile(BytesIO(original)) as reference:
        assert archive.namelist() == reference.namelist()
        for member in archive.namelist():
            assert archive.read(member) == reference.read(member), member
    print("Verified source members", len(archive.namelist()))
    assert json.loads(archive.read(base+"/package.json"))["version"] == version
with ZipFile(worlds) as archive:
    for name in archive.namelist():
        data = archive.read(name)
        if name in files:
            assert sha256(data).hexdigest() == files[name]
        else:
            assert convergence or version in ('0.10.0-alpha.2','0.10.0-alpha.3','0.10.0-beta.1')
            assert name in ['evidence/geogenesis/art/estuary-market.jpg','tools/fusion-benchmark.js','docs/fusion.md']
            assert data == Path(name).read_bytes()
    if convergence or version in ('0.10.0-alpha.2','0.10.0-alpha.3','0.10.0-beta.1'):
        suite = json.loads(archive.read("examples/fusion/benchmark.json"))
        assert len(suite) >= 30 and 5*sum(c['split']=='held' for c in suite) >= len(suite)
        for case in suite:
            if isinstance(case['input'], list):
                for member in case['input']:
                    assert archive.read(member)
    if convergence or version in ('0.10.0-alpha.3','0.10.0-beta.1'):
        holdout = json.loads(archive.read("examples/spatial/holdout.json"))
        assert len(holdout) == 27 and len({c["sha256"] for c in holdout}) == len(holdout)
        for case in holdout:
            raw = archive.read(case["input"]) if "input" in case else case["text"].encode()
            assert sha256(raw).hexdigest() == case["sha256"]
with ZipFile(offline) as archive:
    assert revision in archive.read("README.txt").decode()
    for name, expected in files.items():
        assert sha256(archive.read(name)).hexdigest() == expected, name
with ZipFile(evidence) as archive:
    assert json.loads(archive.read("build-manifest.json")) == manifest
    if info["pagesRun"] != "candidate":
        live = json.loads(archive.read("verification/live/browser.json"))
        links = json.loads(archive.read("verification/all-online/report.json"))
        assert live["source"] == "https://styayur.github.io/V2Wpro/"
        assert len(live["cases"]) == 4 and not live["errors"]
        if convergence or version in ('0.10.0-alpha.2','0.10.0-alpha.3','0.10.0-beta.1'):
            preview = live["source"]+("preview/convergence/" if version.endswith("beta.1") else "preview/spatial-cognition/" if version.endswith("alpha.3") else "preview/toposemantics/")
            if convergence:
                preview = live["source"] + ("preview/convergence-rc/" if candidate else "")
            assert links["base"] == preview
            semantic = json.loads(archive.read("verification/semantic/browser.json"))
            editor = json.loads(archive.read("verification/fusion/ui.json"))
            assert semantic["pass"] and not semantic["errors"] and not semantic["offline"]
            assert editor["pass"] and editor["migration"]["unchangedRulesAndGraph"] and not editor["errors"]
            assert editor["fusion"]["kinds"] == ["image","text"] and editor["history"]
            if convergence:
                def proof(name):
                    return json.loads(archive.read("verification/"+name))
                assert info["physicalMobile"] == "NOT_VERIFIED"
                if current:
                    assert info["endurance"]["commit"] == revision and "inheritedFrom" not in info["endurance"]
                    verify_soak(archive)
                    if cosmogenesis:
                        coast = proof("coast/browser.json")
                        assert coast["base"] == preview and not coast["errors"]
                        assert {r["theme"] for r in coast["rows"]} == {"shipyard","strait","highport"}
                        for r in coast["rows"]:
                            assert r["generator"] == "v2w-cosmos/1@" + version
                            assert r["near"] == 9 and r["tiles"] == 81 and r["editUndoReturn"] and r["exportBytes"] > 0
                    if mnemosyne:
                        memory = proof("memory/browser.json")
                        assert memory["base"] == preview and not memory["errors"]
                        assert memory["generator"] == "v2w-cosmos/1@" + version
                        assert memory["traffic"] == .79 and memory["visits"] == 1 and memory["localUndo"]
                        assert 0 < len(memory["changed"]) < 81 and memory["exportBytes"] > 0
                        assert "BLOCKED" in memory["passage"] and "CLEAR" in memory["passage"]
                        assert [f["strategy"] for f in memory["flights"]] == ["manual", "guide", "glide"]
                        assert memory["archive"] >= 2 and memory["checked"] > 0
                        hit = memory["contact"]
                        assert hit["tick"] == 589 and hit["envelope"] == "shield" and hit["actual"] != hit["intended"]
                        assert memory["repair"]["format"] == "v2w-tidal-repair/1" and memory["repair"]["edits"]
                    # The historical Tidal contact witnesses still use their
                    # original adapters and generator, even on a newer site.
                    actual = proof("tidal/repair.json")
                    assert actual["pane"] is True and len(actual["rows"]) == 2
                    assert {(r["name"], r["seed"]) for r in actual["rows"]} == {("snowmelt",8131),("estuary",8207)}
                    assert actual["sourceCommit"] == info["integrationReview"]["commit"]
                    for row in actual["rows"]:
                        before, after = row["before"], row["after"]
                        assert before["first"]["editable"] and before["first"]["status"] == "HIT"
                        assert before["impacts"] and before["first"]["tick"] in before["impacts"]
                        assert before["revision"] == dict(theme=after["key"], seed=row["seed"])
                        assert after["key"] != before["key"] and after["ticks"] > before["ticks"]
                        assert not after["impacts"] and after["first"]["status"] == "NO_CONTACT"
                        for stage in ("original", "revised"):
                            packet = proof("tidal/" + row["name"] + "-" + stage + "-flight.json")
                            assert packet["generator"] == "v2w-stream/0.13.0" and packet["engine"] == "jielliuq/0.10.0"
                else:
                    assert info["endurance"]["inheritedFrom"] == "v0.10.0-beta.1"
                assert info["integrationReview"]["status"] == "PASS"
                assert info["track"] == ("prerelease" if candidate else "stable")
                assert proof("viewport/viewport.json")["pass"]
                route = proof("region/report.json")
                assert route["pass"] and not route["errors"] and route["source"] == preview
                before, after = route["runs"]
                assert before["feedback"]["impacts"] > 0 and after["feedback"]["impacts"] == 0
                assert before["sha"] != after["sha"]
                for row in route["runs"]:
                    motion = proof("region/"+row["label"]+"-motion.json")
                    assert motion["VERSION"] == "0.7.0" and motion["sha256"] == row["sha"]
                assert len(proof("cognition.json")["rows"]) == 61
                assert len(proof("legacy.json")["rows"]) == 34
                assert proof("verification.json")["manifestSha256"] == info["siteManifestSha256"]
            elif version == "0.10.0-beta.1":
                verify_soak(archive)
                assert info["integrationReview"]["status"] == "PASS"
            else:
                hour = json.loads(archive.read("verification/final-hour.json"))
                assert hour["pass"] and not hour["errors"] and hour["verifiedSeconds"] >= 3600
                assert hour["manifest"] == {n:files[n] for n in ["app.js","terrain-worker.js"]}
        required = set(json.loads((site/"worlds.json").read_bytes()))
        required.update(("celestial-archipelago", "silk-expanse", "luminous-subterra",
                         "snowmelt", "estuary"))
        if cosmogenesis:
            required.update(("shipyard","strait","highport"))
        assert required <= {row["id"] for row in links["results"]} and not links["errors"]
print(checks.read_text())
print("Seven verified assets for", revision)

"""Package a stamped build. Reopen Open.html without a server or installer."""
import base64
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
site = Path(sys.argv[1] if len(sys.argv) > 1 else 'dist')
out = Path(sys.argv[2] if len(sys.argv) > 2 else '.v2w/release')
out.mkdir(exist_ok=True, parents=True)
manifest = json.loads((site / 'build-manifest.json').read_bytes())
index = json.loads((site / 'worlds.json').read_bytes())
if 'custom' in index:
    raise ValueError('Personal worlds are excluded from distribution')
for name, digest in manifest['files'].items():
    if hashlib.sha256((site / name).read_bytes()).hexdigest() != digest:
        raise ValueError(name)

def encode(name):
    return base64.b64encode((site / name).read_bytes()).decode('ascii')

# Embedded world documents replace HTTP fetches, including the historic
# shared beacon. Videos, styles and thumbnail files remain relative.
data = dict(index=index, worlds={name: json.loads((site / location).read_bytes())
                                for name, location in index.items()},
            beacon='data:model/gltf-binary;base64,' + encode('examples/assets/beacon.glb'))
bootstrap = """<script type="module">
const moduleFile=text=>URL.createObjectURL(new Blob([Uint8Array.from(atob(text),c=>c.charCodeAt(0))],{type:'text/javascript'}));
window.v2wFiles=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('%s'),c=>c.charCodeAt(0))));
window.v2wFiles.worker=moduleFile('%s');
await import(moduleFile('%s'));
</script>""" % (base64.b64encode(json.dumps(data).encode()).decode(),encode('terrain-worker.js'),encode('app.js'))
entry = (site / 'index.html').read_text('utf-8')
tag = f'<script type="module" src="./app.js?v={manifest["version"]}"></script>'
if entry.count(tag) != 1:
    raise ValueError('Unexpected entry point')
files = {name:(site / name).read_bytes() for name in [*manifest['files'],'build-manifest.json']}
files['Open.html'] = entry.replace(tag,bootstrap).replace('style.css?v='+manifest['version'],'style.css').encode()
files['README.txt'] = ('Extract the entire ZIP and open Open.html in a WebGL2 browser. '
                       'Export projects to files before moving the folder.\n'
                       '完整解压后，用支持 WebGL2 的浏览器打开 Open.html。移动目录前请先导出工程。\n'
                       +manifest['version']+' '+manifest['commit']+'\n').encode()
for file in ['docs/autogenesis.md','docs/frontier-research.md','docs/sdk.md','docs/convergence.md','docs/spatial.md','docs/fusion.md','docs/toposemantics.md','docs/integration.md','docs/manual.md','docs/manual.zh-CN.md','docs/release-'+manifest['version']+'.md','docs/geogenesis.md','docs/consolidation.md']:
    files[file]=(root/file).read_bytes().replace(b'../web/guide.html',b'../guide.html')
for file in ['stream/tidal.d.ts','stream/study.d.ts','stream/flight.d.ts','sdk.d.ts','src/agent.d.ts','stream/index.d.ts','tools/agent-example.js','tools/region-play.js','tools/static-motion.js']:
    files[file]=(root/file).read_bytes()
files['docs/compiler.md']=(root/'docs/compiler.md').read_bytes()
for folder in ['evidence/convergence/gallery','evidence/convergence/gallery-en','evidence/convergence/legs','evidence/convergence','evidence/spatial','evidence/fusion', 'evidence/toposemantics', 'evidence/integration']:
    for file in sorted((root/folder).iterdir()):
        if file.is_file() and file.suffix in ['.jpg','.png','.json','.webm']:
            files[file.relative_to(root).as_posix()] = file.read_bytes()
files['skills/v2wpro/SKILL.md'] = (root/'skills/v2wpro/SKILL.md').read_bytes()
archive = out/('V2Wpro-v'+manifest['version']+'-offline.zip')
with ZipFile(archive,'w') as z:
    for name, content in sorted(files.items()):
        z.writestr(ZipInfo(name), content, compress_type=ZIP_DEFLATED, compresslevel=9)
print(hashlib.sha256(archive.read_bytes()).hexdigest(),archive)

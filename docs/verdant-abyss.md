# Verdant Abyss · 翠渊

Use Node 24 from a clean checkout. The export destination must be new. Omitting the world argument still selects Vertical Core.

```sh
npm ci
node cli.js hybrid-export 630317 playtest/canyon verdant-abyss
node cli.js hybrid-verify playtest/canyon --reproduce
node cli.js hybrid-verify playtest/canyon --mesh-only --reproduce
node tools/qualify-abyss.js playtest/canyon
node tools/contract-manifest.js --check
npm test
```

The [shipped package](../examples/verdant-abyss/manifest.json) follows hybrid-world v1. Asset descriptors bind bytes, SHA-256, MIT origin, recipe fingerprint, transform and bounds. The existing structure table stores geological landmarks in its buildings field. Its optional splat contains only the distant karst.

In [the generator](../src/verdant-abyss.js), distance into the gorge is 480 minus z, in metres. Two eased centerlines shape the cliff folds and share a level approach. Follow the amber edge left through the root bridges and crystal vault to the river, or the coral edge right up to the waterfall terraces. Both level out before a 190 m run-out. The seed changes both bend radii, exposed rock and island profiles. Stable IDs belong to physical GLB nodes. Texture tiles, plants, water and crystal light are render-only.

[Readback](../src/abyss-validation.js) measures continuous segment-to-solid distances plus downward support samples spaced at most 2.5 m apart. The 3.2 m body radius is unchanged. Distances in the [report](../acceptance/urbanogenesis/verdant-abyss.json) distinguish center clearance from spare clearance. These geometric tests confer no motion qualification. Use Jielliuq's separate stock 120 Hz records for seed 630317. The other tested seeds, 0 and 4294967295, cover generation only.

## 开发与复核

使用 Node 24，按上方命令在新目录导出。省略世界名时仍生成原有的垂直核心。清单沿用 hybrid-world v1，记录各文件的字节数、哈希、许可和生成源码指纹。结构表沿用 buildings 字段表示地貌。可选远山资源不影响物理身份。

飞机从 [0, 152, 480] 面向负 Z 轴进入中央裂谷。左侧琥珀线沿内壁下降，穿树根桥、玉石拱和晶洞到河谷。右侧珊瑚线沿瀑布平台升高后下降。末段留出 190 米脱离空间。种子改变弯道、岩层、岛屿和石柱形状。碰撞节点各自持有稳定身份。水幕、植物和晶体发光只参与渲染。

验证器重新打开实际 GLB，逐段检查机体净空，并以不超过 2.5 米的间距沿负 Y 轴核对所属曲面。报告同时给出中心距离和扣除 3.2 米机体半径后的余量。仅固定种子 630317 对应下游运动记录。其余两个种子只验证生成和几何。

## Development attempts · 开发记录

The first export rejected a duplicate waterfall route and landmark anchor. Route anchor IDs now end in -line. Visual inspection of the first successful export found unsupported arch feet and a bare basin. The shipped revision adds abutments, islands, irregular rims and finer mineral seams. After the version bump the contract check correctly rejected the old 0.6.0 index. Regenerating the index included both world manifests. The local Windows run passed 55 tests with Node 24.24.0 and FFmpeg.

[CI attempt 48958698953](https://github.com/styayur/V2Wpro/actions/runs/48958698953) detected a macOS arm64 package reproduction mismatch on the first candidate, while Windows and Linux reproduced it. The compiler rounds JSON coordinates and semantic anchor transforms to micrometres and rounds distant bounds outwards. Every resource still requires the exact digest.

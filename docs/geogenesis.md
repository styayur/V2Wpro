# Geogenesis · 地貌创生

[中文手册](manual.zh-CN.md) · [English manual](manual.md) · [开放生成器](../stream/README.md) · [可复制的工程](../examples/cases) · [验收目录](../evidence/geogenesis)

本文记录 [0.9.0](https://github.com/styayur/V2Wpro/releases/tag/v0.9.0)。下方两个在线链接打开当前网站。复现当时的地貌与包摘要，请用该版离线包和源码。

## 设计边界

v0.9.0 在 41882aea043bf94ec3b638f9b9f9ba2781309883 的巩固版本上开发。流式生成器仍以 220 米为区块边长。旧版三主题、WorldIR 1.0 和 2.0 的有限解释器及其历史 SHA-256 保留。0.8.0、0.8.1 的实际页面分别导出群岛 24757、织野 507816、天井 16838。导入和刷新后 GLB 长度与摘要均相同。参见[上上版](../evidence/geogenesis/import-080.json)和[上版](../evidence/geogenesis/import-081.json)。新建工程使用 0.9.0，版本不同会改变 GLB 头部。

| 层 | 运行对象 | 可验证的边界 |
| --- | --- | --- |
| 设计 | v2w-scene/1 | 输入摘要、对象、相对方位、置信度、未决信息、镜头和边 |
| 宏观 | basin、network | 跨区块河道、分水区、汇入口、主河与静水段 |
| 中观 | district、cave | 聚落等级、街区道路、门户、双层岩廊 |
| 局部 | geography、structures | 实体地面、桥面、建筑、树与石笋 |
| 运行 | packet、stream-view | 两个工作线程，九块近景实体，七十二块远景代理，水面合批 |
| 运动 | inspector、Skimmer | 三角面保守扫掠、固定步与实时操纵分别报告 |
| 重现 | v2w-project/1 | 生成器、种子、规则、布局、来源、相机和显示参数 |

[生成契约](../contracts/geography.json)和[场景图结构](../schema/scene-graph-1.json)随世界包发布。独立生成器通过 geoThemes 提供新主题。旧宿主仍能遍历原来的三项 themes。调用 geography 时只传几何规则，工程中的 sunlight、warmth、mist、speed、radius 由上层解释。流式入口按全局格点生成，只有提交给 WebGL 和 GLB 的顶点转为局部坐标。近远景共用边界采样、洞口拓扑和水面裁切。远景简化树冠、装饰与窗户。运动查询只读近景实体。

## 真实运行

[雪融长谷](https://styayur.github.io/V2Wpro/?world=snowmelt&seed=66107)包含主河、支流、缓流湖段、林带、雪线和两层洞穴。[铜岸港](https://styayur.github.io/V2Wpro/?world=estuary&seed=8131)在同一套规则中启用人工地表。改变 settlement 会切换聚落和路网，雨量与河宽同时影响流量尺度和岸线。两个世界都可从 B 新建。

![谷地](../evidence/geogenesis/art/snowmelt-orbit.jpg)

![港镇](../evidence/geogenesis/art/estuary-orbit.jpg)

[鸟瞰](../evidence/geogenesis/art/estuary-overview.jpg) · [近水低空](../evidence/geogenesis/art/snowmelt-surface.jpg) · [天井](../evidence/geogenesis/art/snowmelt-shaft.jpg) · [暗河](../evidence/geogenesis/art/snowmelt-deep.jpg) · [剖面](../evidence/geogenesis/art/snowmelt-section.jpg) · [异种子](../evidence/geogenesis/art/snowmelt-other.jpg) · [隧道](../evidence/geogenesis/art/estuary-portal.jpg) · [集市](../evidence/geogenesis/art/estuary-market.jpg) · [检测记录](../evidence/geogenesis/art/checks.json)

首版水位插值延伸到了远离支流的街区，实景中一片屋顶露出水面。现限定支流影响范围，逐三角裁切水面。首次隧道顶部相邻截面有缝，改为按共同站点采样。又修订了洞口岩层、拱门、农田和树冠。证据包 verification/failed 保留早期画面。仍可见规则街坊重复、洞穴横截面的格点感、远近树冠切换、低角度的颜色分界和剖视时的开放切边。大量世界坐标下的渲染精度受 GPU 浮点数限制。

## 研究与取舍

- [Génevaux 等的水文地形建模](https://cs.purdue.edu/homes/bbenes/papers/Genevaux13ToG.pdf)启发了先组织水系后切出地表的顺序。模型以宏观河槽、沿程水位、局部脊线和岩层噪声形成阶地、坡面和峡谷。水位沿正 Z 非升，湖段持平，解析支流接入主河。侵蚀是距离加权的视觉近似。没有输沙、流速、地下水补给或河床随时间演变的物理模型。
- 参考 [O’Callaghan 与 Mark](https://www.sciencedirect.com/science/article/pii/S0734189X84800110)、[Priority-Flood](https://arxiv.org/abs/1511.04463) 和 [GRASS r.watershed](https://grass.osgeo.org/grass-stable/manuals/r.watershed.html)。在相同连续高度函数上做有界优先淹没、八邻域坡降及逆序面积累积。河道和窗口边缘都是出口。平坦区沿首次到达的溢流路径排出。各出口面积之和等于窗口面积。调查结果仅供局部检查，不会因相邻区块加载顺序而改写地表。没有移植 [RichDEM](https://github.com/r-barnes/richdem) 的 GPL 算法代码。
- [道路生成中的地形代价](https://perso.liris.cnrs.fr/egalin/Articles/2010-roads.pdf)和[城市生成](https://people.eecs.berkeley.edu/~sequin/CS285/PAPERS/Parish_Muller01.pdf)提供道路等级与地形适配思路。这里用有界的连续干道、沿河纵路、街坊网格与分段标高。跨水区抬升桥面，桥墩跨越河床，山口用带内壁和拱圈的明挖覆土段。没有全局最优路径求解、车辆交通模拟或城市经济模型。
- [建筑形状语法](https://course.khoury.northeastern.edu/cs5150f13/readings/muller_buildings.pdf)启发了房基、楼层、屋顶、钟楼和檐廊的组合规则。[Deussen 等的生态建模](https://graphics.uni-konstanz.de/publikationen/Deussen1998RealisticModelingRendering/index.html)启发了先确定生境再选择树群。地表湿度、热量、高度、坡度、离水距离和林团噪声影响树种与覆盖度。当前实现没有逐株生长模拟。
- 洞穴使用分层网格，按实际开口删除地表与顶板，沿洞口周界生成同坐标衔接的岩壁。两条有底有顶的河廊通过下层竖井连接。可穿过第一入口、两次改变层位，再由相隔 880 米的入口返回。下层河谷的水面不构成浮力或可游泳介质。
- [场景图研究](https://www.cv-foundation.org/openaccess/content_cvpr_2015/html/Johnson_Image_Retrieval_Using_2015_CVPR_paper.html)用于设计对象和关系的分离表达。按 [glTF 2.0 规范](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)读取静态三角面、索引、节点变换和实际包围盒。使用包锁内的 [Three.js · MIT](https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE)。对比了 [PySceneDetect 的内容检测](https://www.scenedetect.com/docs/latest/api/detectors.html)及其 [BSD-3-Clause 许可](https://raw.githubusercontent.com/Breakthrough/PySceneDetect/main/LICENSE)。运行时采用自写的有界颜色区域与镜头差异分析，未引入这些论文或工具的程序源码。研究页面与论文仅作设计参考。

## 场景图和 Agent

运行 `node tools/geogenesis.js INPUT NEW_DIR 4 8131`。输入可以是素材，也可以是修订过的 scene.json。1 至 8 次预算内保留所有尝试、最高分合格工程及拒绝理由。检查器从真正生成的三角网格检查航门与洞穴的球体净空，并核对生成对象、河岸距离、主路避让、局部汇水和群落。硬失败禁止入选。评分公式见 [survey.js](../src/survey.js)。分数只适合比较同一输入和相同约束下的尝试，不衡量图像相似度，也不给飞行资格。

| 来源与生成对照 | 图与保留关系 | 4 轮中选用 |
| --- | --- | --- |
| [公有领域河曲航拍](../evidence/geogenesis/art/meanders-comparison.jpg) | 12 个主河控制点、2 片林地，11 条河道顺序边 | 第 1 次，94.843 |
| [自制建筑 GLB](../evidence/geogenesis/art/district-comparison.jpg) | 95 个几何节点、3420 个索引引用，保留 15 个代表体量，14 个方向关系 | 第 2 次，84.892 |
| [原创透视视频](../evidence/geogenesis/art/reference-comparison.jpg) | 单镜头、74 个候选跨帧对应，8 道航门，7 段顺序关系 | 第 1 次，97.136 |

[原图授权和来源](../examples/CREDITS.md) · [图像工程](../examples/cases/meanders) · [建筑工程](../examples/cases/district) · [视频工程](../examples/cases/reference) · [失败记录](../evidence/geogenesis/rejections.json)

视频为仓库原创合成研究。四秒序列里的相对扩张引导 569.59 米设计航路，193 段保守净空检查的最低余量为 7.322 米。CLI 从管道解码，浏览器通过本机媒体解码器取样。编解码与采样时间差异可能改变图像和视频分析结果。需要确定重放时请保存场景图和工程。图像行投影和流向属于设计假设。GLB 分析用真实世界变换后按比例选择代表性体量，建筑地基贴合新地面。层级路径保留在证据中。场景图允许标注遮挡、朝向、包含和邻接。当前编译器对方位、河道和航路顺序施加强约束，其他关系供复核。坐标 Y 是来源记录，地基高度由地形解算。

室内房间样本产生 136 对暖色区域匹配，相对扩张为零，却曾被误判成八道航门。已拒绝此类弱透视输入，并保留原始失败摘要。相机运动与物体运动仍有歧义，门形识别适用于窄类透视素材。文字只支持有限词汇、方位、数量和生境。冲突案例把“西岸三塔”的第三座移到东岸，四轮均因方位冲突被拒。导入不可信文件时拒绝不支持的几何、外部引用、越界属性、重复父节点和过量顶点。没有通用分类器、深度估计、完整逆向重建或商业在线服务依赖。

## Motion evidence and replay

[Workshop travel](../evidence/geogenesis/travel.json) · [Six game reports and static matrix](../evidence/geogenesis/joint.json) · [Translation sidecar](../contracts/rigid-region-experimental.json) · [Isolated consumer](../evidence/geogenesis/rigid.json)

The independent 0.9.0 generator archive from the committed LF files has SHA-256 3f8008681126787978f9a047c39981605c37edf1f3a41b9ce1d0673b4d6a3f0f. An earlier Windows candidate had an extra carriage return at the last line of stream/index.js. The release verifier checks each member against Git, including file names, lengths and bytes. A local npm pack should use a fresh checkout or the source ZIP. An offline installation reproduced 45 near and distant pairs. The static host was Skimmer-Scraper 0.17.0 at 84c9f6e8201387e9d1481d5391152d2a30a4057f and the engine package was Jielliuq 0.6.0 at aeb4f32d3634fa521d2eb2b1e4ff6791c41c489a. The 29-seed fixed-step matrix produced [the same 870 rows](../evidence/consolidation/routes.json) as 0.8.1, minimum 2.376 m. The first run of the companion seam test took 5.626 s against a 5 s timeout. With the same limit the complete retry passed all six tests. Host and engine pins are in the release manifest. The game captures and installation method retain the [Skimmer source](https://github.com/styayur/Skimmer-Scraper/tree/84c9f6e8201387e9d1481d5391152d2a30a4057f) and AGPL-3.0-only attribution.

The disposable Vite game build is marked dirty and whitelists only inspected static GLB digests in experimental mode. The standard host may still select legacy motion for an unknown GLB. All six imports used the actual game clock and browser keyboard. No manual clock stepping was used. Two valley exports each cover 49 tiles in one static file. Isles travelled 10401.9 m and glided continuously for 10143.4 m. Silk travelled 10403.7 m and glided 10135.4 m. Both explicitly detached. Silk previously hit a wall after 6973.8 m. The successful pilot used a timed key press without an extra browser query while the key was held. Timing remains significant. Vault exited underground and the second vault trial returned through another shaft.

Snowmelt and Copper Quays flew 304.15 m and 306.35 m at altitude. These flights used 71040 and 36598 actual collision triangles respectively, with no gliding claim. An initial check missed the host offset. The first town entry exceeded the allowed bounding distance. Earlier reports also correctly failed to match a different camera tile. The final test restores the entry tile, applies the real importer offset and checks the original GLB byte length and SHA-256. All six accepted reports had zero impacts. See verification/game and verification/video in the evidence ZIP. Upstream cross-column stalls and neutral departure issue #8 remain open research items as described in [Consolidation](consolidation.md).

The workshop tour loaded and retired tiles in real time. Snowmelt travelled 10241.2 m in 63.22 s and Copper Quays travelled 1823.6 m in 29.42 s, both with zero impacts and waits. Stationary poses do not count towards these distances. Two 3 m conservative samples could not certify portal clearance. With the same body radius and a finer 0.25 m spatial step, 7295 segments over the actual town path yielded at least 1.021 m spare. The original coarse result remains in the evidence. This geometric check does not model the game's attitude or steering.

The optional v2w-rigid-region/1-experimental document binds identity, generation version, cell frame, triangle bytes, origin, translation, swept bounds and a half-open interval of 240 ticks at 120 Hz. The consumer regenerates and compares the complete binding. In the isolated [Jielliuq 0.7.0-alpha.1](https://github.com/styayur/Jielliuq/releases/tag/v0.7.0-alpha.1) probe, one Isles tile moved at 8 m/s. Preview and committed movement matched. Capture led to gliding, release at tick 144 and exact restoration at 192. No deforming meshes, arbitrary rotations, moving streamed neighbourhoods or default production admission are claimed. The independent migration deck drafts were never merged into this workflow.

## Acceptance measurements

Local Node 24 testing passed 133 cases, including the shared video input boundary. The contract check verified 35 files. Package audit reported zero known vulnerabilities. [The original 1280 × 800 study](../evidence/geogenesis/compare.json) measured hardware P95 8.5 ms on both 0.8.1 and 0.9.0. The 960 × 600 [legacy-world motion stress run](../evidence/geogenesis/move.json) measured 8.6 ms median of leg P95s, compared with 8.5 ms at consolidation. It covered 33 legs in 303.959 seconds, loaded 7122 tiles and retired 7041. The terminal count was 81 resident and 9 near. Sampled JS heap peaked at 51328262 bytes. No load waits occurred. The 2354 downward movement blocks reflect contact with terrain under the keyboard stress script. These are not aircraft impacts. The longer mixed log, browser observations, trial recordings, independent consumer, audit and failure reports are in the release evidence ZIP.

## Reproduction

Start in a fresh v0.9.0 checkout with LF line endings. Use Node 24, run `npm ci`, put FFmpeg on PATH or set FFMPEG, then run `npx playwright install chromium firefox`. Set D3D=1 on the Windows hardware run. For Firefox use a compatible Playwright browser directory. Keep headroom for video encoding. The extended soak records measured displacement, active time and wall time separately. The 30-minute mixed measurement started on a candidate before the final art, entry and UI corrections. See verification/mixed.json for the exact app and worker digests. The shorter final run is separate. Hardware results are specific to the shared test machine. Physical iOS and Android and the optional eight-hour test remain unverified.

```sh
npm test
node tools/licenses.js
npm audit --audit-level=high
node tools/contract-manifest.js --check
npm run build
npm run evaluate
node tools/geo-play.js dist playtest/geography
node tools/compare-scenes.js dist playtest/geography
node tools/geo-tour.js dist playtest/expedition
node tools/geo-play.js dist playtest/mobile touch
node tools/geo-play.js dist playtest/firefox firefox
node tools/endurance.js dist 300 playtest/move.json
GEOGRAPHY=1 node tools/soak.js dist mixed 1800 playtest/mixed.json
node tools/geogenesis.js examples/reference.mp4 playtest/arches 4 8131
npm pack ./stream
MORPH_PROBES=1 node tools/joint.js HOST HOST/vendor/jielliuq-0.6.0.tgz v2w-stream-0.9.0.tgz
GEOGRAPHY=2 node tools/build-motion-trial.js HOST playtest/imports
RECORD=1 TAP=1 node tools/pilot.js HOST/dist-geo playtest/imports silk playtest/silk 10400
RECORD=1 node tools/pilot.js HOST/dist-geo playtest/imports estuary playtest/estuary 300
node tools/rigid-probe.js ALPHA_AGENT playtest/translation.json
```

HOST refers to a disposable installed source archive with SOURCE_REVISION.json. ALPHA_AGENT is the independently verified and installed agent distribution. On Windows set environment variables through PowerShell before invoking each command. For other imported files use isles, vault, return and snowmelt with the same procedure. Do not combine the static, streaming and isolated rigid results.

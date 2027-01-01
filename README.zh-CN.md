# V2Wpro · 世界记忆 · 0.15.0

[打开世界编辑器](https://styayur.github.io/V2Wpro/) · [下载离线版](https://github.com/styayur/V2Wpro/releases/latest) · [中文手册](docs/manual.zh-CN.md) · [English](README.md)

本页介绍 **0.15.0 源码**。下载前看发行标签，在线使用前看[网站构建清单](https://styayur.github.io/V2Wpro/build-manifest.json)中的版本，两者可能不同。修改前先导出工程 JSON。若当前版本没有「世界记忆」，可按下文步骤在本机运行这份源码。

在 **0.15** 中按 **B → 造船湾**，进入 **E → 生成规则 → 世界记忆与风格**。改变建筑高度与屋顶年代，应用笔刷并保存。展开「飞行实验」可试算移动交会，或使用三种脚本试飞。将[原始雪融航迹](examples/tidal/snowmelt-original-flight.json)载入 **E → 潮汐重放**，对比并导出拱肋修订。[记忆操作与算法](docs/memory.md) · [0.15 说明](docs/release-0.15.0.md)

使用 0.14 时，按 **B** 打开造船湾、琉璃海峡或琥珀山港。进入 **E → 生成规则**，设置飞行器限制、检查 2.64 公里航路或单独调整一个街区。也可在 **B → 从素材生成 → 反演海岸规则** 输入「船厂，节距 28」。[海岸操作、接口与实验](docs/sea-lanes.md) · [0.14 说明](docs/release-0.14.0.md)

V2Wpro 用规则生成可探索的三维世界。从天穹群岛出发，选中台地，沿曲面漫游，或切开地形查看洞厅。按 **B** 打开世界库，**E** 操作当前世界，**i** 查看手册。在 Genesis 里修改规则、对比结果，保存工程或把九块近景导出为静态 GLB。可用本地视频抽帧、图片、文字和 GLB 统计生成规则建议，逐项复核后再用于创作。

0.15.0 首次打开时可读取 0.14.0、0.13.0、0.10.0 或更早的世界库，新工程保存在独立库中。保留旧库和原始素材。

[自生世界指南](docs/autogenesis.md)介绍本机深度图导入、增量验证、有限范围编辑与航迹驱动修订。详见[0.13 说明](docs/release-0.13.0.md)及[已发行版本](https://github.com/styayur/V2Wpro/releases)。

手机默认铺满可用视口。轻触图层图标打开世界库，滑杆图标打开工具，i 查看说明和切换语言。在河口或融雪工程中选择「保存与导出 → Skimmer 飞行区」，导出可在 Skimmer 0.18.0 本地飞行的静态区域。

## 试改一条航线

导入汇流盆地工程，按 E 打开生成规则，选择检查洞廊净空。进入上层洞廊后按 W 向西直飞，触碰后松开，重新检查净空。比较延伸距离，导出复核记录或应用方案。沿同一方向复飞约 50 米后松开，复查触碰情况。可回望入口并撤销修改。

从世界库导入[视差峡谷](examples/spatial/falls/project.json)或[双桥台城](examples/spatial/quays/project.json)。按 **E → 生成规则 → 空间关系**，先预览优化，再决定是否生成。[研究与限制](docs/spatial.md)

按 **B → 从素材生成**，同时选择 [河曲航拍](examples/meanders.jpg) 与 [盆地描述](examples/fusion/basin.txt)，再点「空间关系」。检查联结后的来源和冲突。也可从世界库直接导入 [汇流盆地](examples/fusion/basin/project.json) 或 [层城](examples/fusion/citadel/project.json)。[协议与实测](docs/fusion.md) · [稳定站点](https://styayur.github.io/V2Wpro/)

![双桥台城](evidence/spatial/quays.jpg)

[雪融长谷](https://styayur.github.io/V2Wpro/?world=snowmelt&seed=66107)和[铜岸港](https://styayur.github.io/V2Wpro/?world=estuary&seed=8131)共享流域、生态和双层地下通道。沿河走到市集，穿过桥隧或进入暗河。B → 从素材生成 → 提取空间布局可编辑场景图。旧版配色研究保留。

![雪融长谷](evidence/geogenesis/art/snowmelt-orbit.jpg)

安装 FFmpeg 后运行 `node tools/geogenesis.js examples/reference.mp4 playtest/arches 4`。按 B 导入 playtest/arches/project.json。输出目录保留场景、评分、失败和素材摘要。详见[生成机制与验收边界](docs/toposemantics.md)和 [Agent 操作流程](skills/v2wpro/SKILL.md)。

![种子 16838 的天穹群岛](evidence/cosmogenesis/desktop-zh.jpg)

[运动检查器](https://styayur.github.io/V2Wpro/?world=topogenesis) · [独立中文教程](https://styayur.github.io/V2Wpro/guide.html#zh) · [生成规则与实飞证据](docs/topogenesis.md) · [English](README.md)

[独立流式生成器](stream/README.md)提供天穹群岛、流光织野、琥珀天井与地貌模块。运行 `npm pack ./stream` 得到浏览器和 Node 模块。核心生成器可独立使用，飞行研究与修订接口另需 Three.js。沿用[研究实验室与反例](lab/experiments/REPORT.zh-CN.md)，正式世界由按坐标请求的区块组成。

天穹群岛和流光织野支持 **E → 保存与导出 → 河谷 GLB**。请同时保存工程，回读诊断时选中“按长河谷区域核对报告”。[验收记录](docs/consolidation.md)区分标准游戏与隔离试验版。

## 快速开始

安装 Git 和 Node 24 后运行以下命令。已有这份源码时，在仓库根目录从 `npm ci` 开始。

```sh
git clone https://github.com/styayur/V2Wpro.git
cd V2Wpro
npm ci
node cli.js preview
```

打开终端给出的网址。也可完整解压离线包，在支持 WebGL2 的浏览器中打开 **Open.html**。清理浏览器前请先导出 JSON 备份。命令行媒体分析使用 FFmpeg，Blender 可选。

用 `npm run build` 构建，`npm test` 测试。用 `npx playwright install chromium` 安装 Chromium 后可执行 `npm run test:sandbox` 和五分钟压力测试 `npm run test:stream`。另见[性能数据与验收边界](docs/cosmogenesis.md)。

## 历史研究

按 **B → 历史** 选择场景，按 **E → 研究面板** 打开原有 WorldIR 工具和适用的运动检查器。Canopy 从参考片中的家具和搁架提取结构；Caldera 从文字简报生成不同高度的地形与分支；Lattice 将自制环形加速动画中的动作应用到分流、汇合的路线。页面可切换种子、查看规则与来源。三个 v0.1.0 世界也在同一入口，其几何指纹保持一致。

## 从证据重建世界

```sh
node cli.js verify examples/reviews/canopy.json clip examples/canopy-source.mp4
node cli.js compile examples/reviews/canopy.json .v2w/reading-rooms.json
node cli.js generate .v2w/reading-rooms.json
node cli.js preview .v2w/reading-rooms.json
```

新视频、图像或关键帧可用 `node cli.js ingest 文件路径` 导入，`node cli.js analyze` 为选定资料生成审阅任务。Coding Agent 或人工解释时序、材料和空间关系，分别记录观察、推断、设计决策及程序化扩展。CLI 校验证据引用、生成开销和玩家球体沿路线的实际净空。审阅完成后，重建、局部修订与生成变体均可离线执行。

把 skills/v2wpro 复制到目标项目的 .agents/skills/ 下即可安装 Agent Skill。处理新素材时需要 FFmpeg，基础体验无需 Blender 或商业 API。离线站点压缩包解压后可运行 `python -m http.server 8000 --bind 127.0.0.1`，再打开 http://127.0.0.1:8000/。

[编译与迁移指南](docs/compiler.md) · [WorldIR 2.0 规范](docs/morphogenesis.md) · [视频案例与反馈迭代](docs/case-study.md) · [对照实验](docs/experiment.md) · [三维资产处理](docs/assets-v2.md) · [下游交换验证](docs/downstream.md) · [素材许可](examples/CREDITS.md)

## 飞行研究

[垂直核心城区](docs/urbanogenesis.md) · [连续体城区](docs/continuum.md) · [飞行验证](docs/contact-study.md) · [翠渊](docs/verdant-abyss.md)

流式视图加载九个物理区块和 72 个仅供显示的远景区块。[应用文件](web/LICENSE) 采用 AGPL-3.0-only，SDK 和独立指南保留 MIT。素材需逐项核对[路径与例外](LICENSING.md)及[来源说明](examples/CREDITS.md)。

## 旧版下载与预览

[0.10 离线包](https://github.com/styayur/V2Wpro/releases/tag/v0.10.0) · [0.10 说明](docs/release-0.10.0.md) · [契约和已知限制](docs/convergence.md) · [工程迁移与 SDK](docs/sdk.md) · [历史 Beta.1](https://styayur.github.io/V2Wpro/preview/convergence/) · [查看历史 Alpha.3](https://styayur.github.io/V2Wpro/preview/spatial-cognition/) · [Alpha.3 说明](docs/release-0.10.0-alpha.3.md)

编辑前请先导出原始 JSON。可从世界库导入 [RC 预览](https://styayur.github.io/V2Wpro/preview/convergence-rc/)导出的文件。

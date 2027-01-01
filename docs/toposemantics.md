> Alpha.2 adds [Semantic Fusion](fusion.md). 以下为 Alpha.1 的协议和实验基线。

# Toposemantics · 空间语义 Alpha

[中文操作](manual.zh-CN.md) · [English field manual](manual.md) · [结构契约](../schema/semantic-1.json) · [研究数据](../evidence/toposemantics/benchmark.json) · [对照实验](../evidence/toposemantics/comparison.json)

## 数据流和适用边界

B 进入素材工具，提交一份本地文件或设计说明。原来的布局分析与配色研究保留。新入口从测量构建 v2w-semantic/1，经硬约束求解、区域与连接编译生成 v2w-project/1。世界库键 v2w.library.toposemantics.1 与稳定版分开。E 可重新打开语义工程，修改对象、锁定坐标、编辑关系、导出语义图、比较生成前后。相机可进入下层和剖面。保存前等候近景与远景完成。参考缩略图和设计文字可随工程导出，分享前核对隐私与授权。

- 旧版 v2w-scene/1 使用 migrate 迁入。三个存档案例经 toScene 逆向投影后逐字段相同，包括来源、未知项、镜头、ID 与设计意图。只有旧版可表达的关系可投影回去。保留原始工程。0.9.1 及以前的生成器标识不能声明新通道或语义来源。WorldIR 导入仍由原验证器处理。
- 对象以米为单位，X 东、Z 南、Y 上。位置、尺度、偏角、来源、证据和置信度来自原图或人工设计。子类型、几何近似、材质和速度描述可保留。实际几何仍受七种生成角色限制。运动字段只用于静态限制和警告，材质描述未自动变为新着色器。
- 按优先级尝试满足硬关系。方向的 gap 为零时沿用原图中心点判据，正值计入旋转包围盒。邻接、相交、分离和包含均为平面近似。软关系只警告。锁定两个端点、循环矛盾、冲突计数、禁止条件、限高或不可落实的硬语义会失败。遮挡、承托、相对运动、通行性和高差可以记为证据，不能直接承诺满足。区域通常约束水平范围，Y 界限为描述信息。净空检验是顶面以上 12 m 的指定探针，最多请求 40 m。
- 编译器把有序河曲放入流域，把聚落与路径并入原地形。connects 生成有碰撞面的分段桥面，gap 在此表示宽度，4–22 m。每段不超过 8 m，按中点分配区块。最多 24 条边、512 段，拒绝重复与重合。实测各段顶点和高于两端屋顶的飞越线，未证明每个端点可步行或可直接滑入建筑。
- 雪融长谷中 upper-gallery 和 lower-gallery 两类硬区域把西部岩层的主洞侧壁打开，按层高和世界坐标生成弯曲支洞，保留岩壁起伏。每层分别检查主洞到分支末端之前的球体净空和末端外探碰撞。可用 gallery.txt，按 E 核对参数。仅支持有限的西侧支洞范围。其他室内、生态、功能或动态区域保留类型与成员，可约束平面位置。
- revise 局部修改指定对象，保留其余对象和锁定信息。求解器可能移动有依赖的未锁对象。编辑后重新验证受影响的设计并重建当前视窗，未实现任意世界的增量网格缓存。用检查器读回真实三角形、锚点、河线、地面积水、道路和洞廊。只有通过 verifySemantic 的候选才可入选。单独调用 compileSemantic 不代表净空验收。

![真实素材与可编辑平面图](../evidence/toposemantics/study.jpg)

![从实拍镜头生成的河谷](../evidence/toposemantics/basin.jpg)

![三塔与连接所在的港区](../evidence/toposemantics/city.jpg)

![下层支洞的实际视角](../evidence/toposemantics/lower.png)

## 输入证据

图像在降采样后按局部色差和区域起点色差搜索四邻域，保留边界框、面积、周长、填充率、线段和边缘强度。分量与竖线给出人工或自然布局假设。单图使用设计投影，深度、真实尺度、消失点和遮挡未知。区域数不等于真实物体数。

视频每秒四帧，最长 36 s。以亮度变化切镜，拒绝过短或缺乏纹理的镜头，按边缘能量选关键帧。最多取 72 个角点候选，用 5 × 5 小块局部匹配并检查次优代价，以中位位移估计主导图像运动，单列残差。每个有效镜头的区域质心、漂移与覆盖面积控制一个河曲的横移与宽度。镜头次序决定设计连通性。跨切镜身份、相机位姿、独立物体运动与真实三维尺度保持未知。CLI 在无法得到多镜头证据时可回退到旧航门分析，明确标记。浏览器的旧布局入口可单独使用。

GLB 仅允许静态内嵌几何。遍历节点变换和真实顶点，保留组件路径、顶点数、轴对齐包围盒、相邻组件间隙与支撑候选。前 100 个组件最多 96 对候选，截断会标记。间隙不能单独证明可通行。建筑开口、功能和室内外划分仍待标注。

文本支持有限中英文词法，包括河岸、方位、数量、园区、道路、林地、地形风格、双层支洞、禁止塔和限高。无法提取设计对象时主动拒绝。允许离线 Agent 以 JSON 提供未知、证据和复杂关系。没有自动调用外部模型。

## 可复现观察

[素材授权](../examples/CREDITS.md) 覆盖真实 NPS 视频、自然照片、合成视频和原创输入。选择 8 项开发案例和 4 项预留案例，基线为 v0.9.0 的 45e08d756edc273c5289031639a778d3224882a1，种子 8131，每项最多三个候选。预留项未用于初次参数选择，个别输入仍来自已知项目，不构成独立外部测试集。结果为可用性计数，没有人工真实三维标注。

|输入|分组|0.9.0|Alpha 实测|
|---|---|---|---|
|Acadia 实拍多镜头|开发|拒绝|13 个河曲，3862 个局部匹配内点|
|meanders.jpg|开发|接受|1 个生成锚点，深度未知|
|district.glb|开发|接受|15 个生成锚点，另留节点测量|
|reference.mp4|开发|接受|旧透视航门回退，8 个锚点|
|harbor.txt|开发|接受|首轮 n5 占用干道，第二轮通过，2 条桥面|
|valley.txt|开发|接受|4 个锚点|
|conflict.txt|开发|接受|数量与禁止条件相斥，拒绝|
|unknown.txt|开发|接受|无可用设计，拒绝|
|estuary-market.jpg|预留|接受|5 个锚点，未校准|
|unseen.txt|预留|接受|7 个锚点，3 条连接，另有洪泛区失败候选|
|impossible.txt|预留|接受|两座塔超过 20 m 限高，拒绝|
|canopy-source.mp4|预留|拒绝|多镜头与透视证据均不足，拒绝|

旧版接受 10/12，Alpha 接受 8/12。Alpha 入选工程 8/8 经 JSON 重编译一致，59/59 个计划锚点有生成证据。五条连接均通过分段实体与高空飞越检查。各项三次候选连同解码用时中位数分别 1502.0 与 1286.0 ms。固定文本换行后重跑全部样本，所有非计时指标与首次记录一致，单机单轮包含早停拒绝，受并发影响。数值未衡量识别准确率。gallery.txt 是后续开发案例，独立于冻结的 12 项。

- 固定种子、塔 ID n4 和 210 m 间距，只把 east 改为 west。两次都读回 estuary.8131.anchor.n4 各 636 个顶点。实际 X 范围由 [342.91,369.09] 变成 [−149.09,−122.91]，Z 范围相同。锁定两个冲突端点会拒绝。说明空间关系确实改变几何。
- NPS 视频与独立 FFmpeg scene 阈值 0.18 做一对一切点比较。13 个有效段的起点均可在 ±0.25 s 内匹配，含片头后首段。该比较只衡量方法间一致性。固定样本 CLI 和浏览器都输出 13 段，两端解码器可能产生不同像素。
- 浏览器脚本实际导入优选工程，核对种子和规则，按 W 3.6 s，检查帧数、位移、命中、等待和错误。另测 UI 冲突、地图、修改、保存、刷新、导出、视频输入与回导。真实游戏的十公里航线属于 [Integration](integration.md)，不可推及本版设计。

## 技术路线选择

|路线|许可与依赖|本轮收益和不足|
|---|---|---|
|本地测量与有界搜索|本次 Alpha.1 源码采用 MIT，浏览器本地解码，CLI 调用系统 FFmpeg，无权重|可重复、可拒绝、能导出几何和证据。缺乏通用语义和度量恢复|
|[OpenCV](https://github.com/opencv/opencv) 特征与光流|Apache 2.0，原生或 WebAssembly，CPU 可用，体积随构建变化|有利于多尺度匹配，需额外部署，未做同机跑分|
|[COLMAP](https://github.com/colmap/colmap) 多视图几何|BSD，另核依赖，稀疏重建可用 CPU，密集阶段需更多 GPU 资源|可估计连续视角，切镜缺少重叠时不可强行共享坐标，未部署|
|[Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2) Small|Small 为 Apache 2.0，24.8M 参数，[权重约 99 MB](https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf/tree/main)，更大版本有非商用限制|有望补充相对深度，仍需推理后端和内存，未下载或测量|
|视觉语言模型|具体许可、体积和硬件随模型变化|可提议名称和关系，需要对照几何证据。当前采用可编辑 JSON 交接，未接入联网推理|

## Agent 工作流

在两个干净目录分别检出 `v0.10.0-alpha.1` 和 `v0.9.0`（后者放在 `../V2Wpro-090`），使用 Node 24 与锁文件安装，准备本机 FFmpeg 和 Playwright Chromium。输出路径须为新目录。Windows 使用 D3D=1 时通过 ANGLE，否则测试工具可用软件绘制。

```sh
npm ci
npx playwright install chromium
npm run build
node tools/toposemantics.js examples/toposemantics/acadia.mp4 playtest/movie 3 8131 dist
node tools/toposemantics.js examples/toposemantics/harbor.txt playtest/city 3 8131 dist
node tools/toposemantics.js examples/toposemantics/gallery.txt playtest/cave 1 8131 dist
node tools/semantic-play.js dist playtest/editor
node tools/semantic-compare.js playtest/comparison.json
node tools/semantic-benchmark.js ../V2Wpro-090 playtest/benchmark.json
```

v2w-study/1 最多 8 次。输入 64 MB，单图 16 MP，CLI 管道解码限时 30 s，禁止读取外部素材。图文档不超过 60000 个 JSON 字符，40 对象、128 关系、24 区域、64 约束。嵌套图另有原格式预算。拒绝非有限数和危险键。保留 semantic.json、candidates.json、result.json、优选 project.json 和可选 browser.json、截图、录像。失败返回非零和 failure.json。原始分析失败时没有可供比较的候选。所有候选失败时 selected 为 null。几何指纹覆盖计划、连接和支洞所在格的顶点、色彩与水体，未对无限世界做全量摘要。

首轮不移动，后续按固定次序沿 Z 尝试调整未锁定建筑。评分来自锚点落实、可识别关系、干地、生物群落和洞廊/航路净空。每个硬失败扣 100 分并失去资格，另扣软警告与移动代价。最低预算 1。SDK 入口为 src/scene-input.js、src/semantic.js 和 src/semantic-study.js，详见 [Agent Skill](../skills/v2wpro/SKILL.md)。无需 API 密钥或 MCP 服务。

下一步优先给跨帧误关联、相机与物体分离、真实室内开口和多地层边界建立人工标注，扩大陌生场景的盲测。再评估可选模型和通用动态关系。当前运动属性、复杂室内及大范围推断均属实验边界。

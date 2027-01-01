# Semantic Fusion · 语义融合

**PASS_WITH_LIMITATIONS** · Alpha.2 研究记录和协议补充。先看[中文手册](manual.zh-CN.md)或 [Field manual](manual.md)。工程导入使用 B。未标定的设计坐标仅适合生成和实验。标注、失败、短片与复现实验均在仓库内，最终构建的长测与线上验证另见发行证据包 verification 目录。

## 一张图如何变成工程

1. src/scene-input.js 与浏览器的本地读取器生成证据。CLI 通过受限 FFmpeg 管道读取 128 × 80 RGB，最多 36 秒、144 帧、每次 30 秒超时。浏览器使用本机解码器，支持在读取中取消。两端的采样和解码并不保证逐像素一致。GLB 保留体块、局部边界和间隙假设。文字通过中英文规则生成要求。地形坡度、森林、聚落、水文、分层支洞等规则下接已有地理生成器。采集输入、推断和人工布局要分别查看。
2. **河曲退化发生在规则编译之前。** Alpha.1 的 photograph 走通用连通域，未把原 observe 的水色行段交给 addImage。新版检查纵向连通分量、绿色区域、有效行数以及行间连续率，再将合格观测迁入统一图。不具备支持的湿地退回局部分割。文件名、种子和素材摘要均不参与分流。水色行中心是像素证据，主河比例、轴线平滑和正南向下游是设计假设。绿色区域支持植被候选，两片林地的位置和范围由程序补全。
3. Guntersville 窄溪首次输出 12 个错误采样，追到了右岸偏蓝的树影。保留 [失败](../evidence/fusion/shadow-failure.json)。增加蓝色窄带的连续路径检查，限制宽度、横移和二阶差分。回归用 960 × 624 图上手读的 8 处位置比对，容差为水平方向 20 像素和纵向 3 像素。它属于开发用例。河曲原图、Koyukuk 斜拍反例与窄溪的授权在 [CREDITS](../examples/CREDITS.md)。额外探索的带机翼航拍、单岸河景和 Vasyugan 远景没有恢复主河，未将它们打包或计为识别成功。
4. [USGS 正射影像](../evidence/fusion/orthophotos.json)补测两个河段。Sunriver 附近的深色水道初次漏检。新增回退路径通过帧内亮度中位数、绿蓝相对红色的优势、植被支持和纵向连通度判断候选，容许相邻支持之间缺一个像素，输出行只取实际水色观测。Deschutes 开发样本得到 11 段，离最近人工读数最大 6 px。Bend 在冻结后独立试验，原路由取得 11 段，最大偏差 8 px，修复前后输出相同。两图均为 640 × 400，有 12 条预选扫描线。手读坐标和 40 px 容差见 test/fusion.test.js。无法推断完整河网或流向。两份实图及来源随 examples 分发。另测秋季斜拍、双湖狭口，均未恢复主河，详见 verification/independent.json、lake.json。
5. src/fusion.js 接受 1–6 份同种子的图，先放非文字。严格相同的证据和设计位置可以去重。文字中的泛指河道按设计 Z 轴一次性关联，保留多份 support。未配准的两条不同水道、歧义身份、锁定冲突或超限会拒绝。重复证据的置信度取最大值，关系支持取边和端点的最小值。数值是启发式权重，未经概率校准。多镜头匹配限制在镜头内。拍摄顺序不产生地理邻接。
6. v2w-semantic/1 继续接受 Alpha.1。migrate 保留旧 ID 和来源。新增字段均可选。objects 的 origin 区分 observed、inferred、specified、procedural、unknown。support 指向 sources 的下标并存证据、置信度和来源性质。candidates 可只含一个类型。uncertainty 的 scale 和 yaw 为 null 表示未知。lift 是厅堂或平台的设计抬升。区域、关系与约束以 ID 联结。measurements 记录人工编辑，metrics.entities 汇出求解、区域、层高、绑定与全局验收结果。未校验的原始声明不能作为已通过的验收记录。见 [结构模式](../schema/semantic-1.json)、[旧协议](toposemantics.md) 和 src/semantic.js。
7. 浏览器多选至多 6 份，包括文字栏，文件总量 96 MB，每文件 64 MB，语义 JSON 入口 250 kB。图上限 60,000 个序列化字符、8 个来源、40 个对象、128 条关系、64 项约束、24 个区域、200 条测量。结构校验、原型键拒绝、预算和 AbortSignal 在读取和求解阶段生效。同步几何检查有工作量上限，尚不能在任意指令中抢占。分享工程前检查缩略图、素材名与说明。浏览器图像解码高水位和恶意编解码器完整覆盖为 NOT_VERIFIED。

## 约束及几何

米制坐标，+X 东、+Z 南、+Y 上。硬边按优先级迭代，至多对象数加一轮，最终逐条复验。零间距方位比较中心，正间距比较投影外缘。distance 的 gap、maxGap 是平面中心距下、上界。相交、包含、分离及区域限制使用 XZ 包围范围。above 和 below 使用实测高低边界。flows 是设计河道顺序与水位检查。connects 和 crosses 生成桥面，gap 在这里表示宽度。disconnected 限于指定桥面网络的传递闭包。硬关系不支持时拒绝。软边默认仅警告，显式 optimize 为真才尝试单步调整，必须降低不满足项的 priority × confidence 总和并保留硬解。循环的广度优先路径提供近似冲突见证，其余失败按相关边或对象报告。建议由编辑者决定是否采纳。无全局最优或严格最小冲突集保证。

compileSemantic 后须单独执行 verifySemantic。编辑器和事务在提交前完成该步骤。它重新编译、检查规则绑定、三角网格、河岸、跨块连接段和四个共同接缝顶点。跨河要求两端岸上异侧并有高于水面的桥段。飞越与洞廊用半径 3.2 m 的路径探针，支洞另试撞端墙。净空约束是对象顶部上方 12 m 处的局部检查，最大探测 40 m。步行可达性、任意障碍的全局路径和连续动力学保证为 NOT_VERIFIED。

[反事实](../evidence/fusion/counterfactual.json)只将 east 改为 west。塔 n4 的 X 范围从 342.91–369.09 变为 −149.09 至 −122.91 m。两个位置都有 636 个顶点。v2w-navigation/1 输出对象、带净空的飞越边、主洞入口和出口及三维折线、支廊和端墙负例、支流水系与显式禁连边。运动标注保留未验证状态，独立刚体实验见下。

## 局部生成与事务

src/incremental.js 比较求解前后的生成规则。移动对象同时展开新旧位置的 190 m 邻域和受地形影响的桥段。河道、航点、种子、全局地形及无法证明安全的改动退回全量。渲染器合并请求，按版本丢弃过期结果，成组替换显示与碰撞资源。已启动的计算可能跑完。检查器指纹对位置、色彩、液面和分组缓冲区做快速比较。边界测试还逐项比较全量重建。指纹只用于诊断。

修订实验使用确定性规则。src/semantic-session.js 的 session(doc, budget) 每次最多 8 次预览。scope 必须含修改对象、关系两端和求解器移动的对象。preview 返回 event、metrics、project 与 committable，失败清除待提交项。apply 接受 commit、rollback、undo、redo。export 产生 v2w-revision/1，replay 重跑并检查完整记录。每次最多 32 项编辑，事务日志上限 56 条。examples/fusion 下两个 revision.json 都包含干道侵入失败。盆地再拒绝四次净空不足，直到同一预算内通过。可用 tools/fusion-worlds.js 在干净的临时检出中再生成这些文件。

### 同机实测

Chromium 160，960 × 600，Radeon 780M。下表是各分段帧间隔分位数的中位数，单位 ms。两版使用相同世界切换顺序、种子和时长。采样有并发负载，无法将差异单独归因于实现。

| 路径 | 时长 | Alpha.1 P50 / P95 / P99 | Alpha.2 P50 / P95 / P99 |
| --- | ---: | --- | --- |
| D3D11 | 120 s | 8.35 / 8.5 / 8.55 | 8.35 / 8.5 / 8.60 |
| SwiftShader | 35 s | 25.1 / 33.4 / 33.5 | 25.1 / 33.4 / 33.5 |

硬件最差分段 P95 两版均为 8.5，P99 从 8.8 到 8.7。此前两个候选的最差 P95 / P99 分别为 16.9 / 33.4、8.7 / 16.6，另存原始记录。硬件 JS 堆采样峰值 45.45 → 43.37 MB，几何峰值两者均 15.30 MB。Alpha.2 的 2625 次 Worker 计时最大 25.0 ms。120 秒窗口内 Long Tasks 观察器未记录长任务。无可比的 Alpha.1 Worker 内部计时。所有数值都是实验采样。

层城同一输出六对交替测量中，局部和全量重建中位数分别为 24.95 和 129.4 ms，缩短 80.7%。六个重建包中只有 (2,0) 指纹变化，其余 80 个区块保留原指纹。每次局部结果都与全量一致。60 次重复编辑和 20 次突发请求后，驻留 81 个区块、50 份几何、10,350,792 字节。计时从提交规则至 Worker 完成后的下一帧，不含同步求解和几何验证。更长编辑周期泄漏风险仍需监测。最终浏览器多素材导入从选择河曲图与说明到显示平面图用时 183.4 ms，JS 堆从 113.76 MB 到采样峰值 114.02 MB，结束时 22.01 MB。该测量含已有项目和垃圾回收，不含浏览器原生解码内存。见 evidence/fusion/ui.json。此前候选的一次记录在发行证据包 verification/import-and-rebuild.json。

## 基准与复验

[34 个案例和依据](../examples/fusion/benchmark.json)含 26 个开发样本及 8 个冻结的文字保留样本。独立保留比例 23.5%，视觉泛化没有独立统计保证。使用同一份标注和三次预算，首次与复验结果均保留。1 个未配准双图场景没有二元真值。11 个应拒绝输入中错误接受 0 个，22 个应接受输入中错误拒绝 2 个。blind B 将否定中的塔名也用于候选生成并被禁止约束拒绝。blind D 的城市布局无法同时满足河谷支洞。属性符合 47/48，分母仅含成功提取的可比较属性。被接受图合计 162 条硬关系。28 条软边中 10 条缺乏验证依据，另 18 条未满足，合计惩罚 1014。默认保留这些观测警告。显式加权优化仅在定向单测中验证，实际样本的软约束满足度仍低。21 个被接受项目（包括无二元标注的双图）均确定性重放并通过适用网格与探针。部分样本没有桥或支洞。实体精确率、召回率、现实关系准确率及跨镜头身份均为 NOT_VERIFIED。

| 同一组 12 个输入 | 接受工程 | 原航拍锚点 |
| --- | ---: | ---: |
| v0.9.0 | 10 | 14 |
| v0.9.1 | 10 | 14 |
| Alpha.1 | 8 | 1 |
| Alpha.2 | 8 | 14 |

接受数量衡量可生成性。参阅 [0.9.0 与 Alpha.1](../evidence/fusion/alpha1.json)、[0.9.1](../evidence/fusion/091.json)、[Alpha.2](../evidence/fusion/comparison2.json) 和 [基准记录](../evidence/fusion/benchmark-final.json)。Acadia 与 FFmpeg 参考切镜在 0.25 秒窗内对齐 13 次，3862 个局部内点属于匹配证据。切镜参考仅作算法对照。无标定相机位姿、独立物体运动、三角测量和跨镜头稀疏三维恢复均未验证。研究过 [COLMAP](https://colmap.github.io/tutorial.html) 的匹配和重建流程，以及 [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2)、[Grounding DINO](https://github.com/IDEA-Research/GroundingDINO) 和 [SAM 2](https://github.com/facebookresearch/sam2) 的深度、检测、分割路径。未引入模型、权重或服务，亦未完成其再分发许可审查。相对深度不能提供实测比例。

## 两个可编辑世界

- [汇流盆地](../examples/fusion/basin/project.json) 由 USFWS 河曲图和盆地说明共同驱动。作者将第二座塔移到对岸，连接跨河桥。主河与程序支流、林地和两层支洞共享地理规则。[指标](../examples/fusion/basin/metrics.json) · [实景](../evidence/fusion/basin.jpg) · [漫游](../evidence/fusion/basin.webm) · [Skimmer 实飞](../evidence/fusion/basin-skimmer.webm)
- [层城](../examples/fusion/citadel/project.json) 从文字和手工阶梯街区设计生成。四座塔、两条垂向硬约束、三个桥段组和地下跨层路线共存。n7 增高到 105 m 的提案挡住同一条 125 m 飞行线。实际键盘飞行撞击后将高度修订至 52 m，局部重建后复飞无新增撞击。探针余量从 −4.629 变为 +7.312 m。[记录](../evidence/fusion/citadel-flight.json) · [实景](../evidence/fusion/citadel.jpg) · [漫游](../evidence/fusion/citadel.webm) · [修订录像](../evidence/fusion/citadel-feedback.webm)

[证据编辑器](../evidence/fusion/evidence.jpg) · [可关闭的三维关系](../evidence/fusion/relations.jpg) · [经济档](../evidence/fusion/economy.jpg) · [触屏布局](../evidence/fusion/touch.jpg)。桌面与触屏仿真由 Chromium 实际渲染。经济档是分辨率缩放演练。实体低端机、Android 和 iOS 为 NOT_VERIFIED。较窄屏幕仍需纵向滚动检查长列表。

## 联动与边界

[实际运行](../evidence/fusion/game.json) 使用 Skimmer 0.17.0 的流式变体和 **Jielliuq 0.6.0**。连续贴面 10003.22 m，斜向 10110.12 m，横向 2203.72 m，竖井最高 552.97 m 后回落，急转助推 1101.17 m。最初把 silk 当作 silk-expanse 走到旧引擎，保留失败。成功路线采样最多 36 区块，没有观察到等待或覆盖遗漏。采样无法排除间隙内短暂停顿。隔离的 #142 检出以盆地工程的确切生成规则替换流式输入，走专用贴面走廊 1250.45 m，未修改生产依赖。专用走廊以外的复杂曲面能力有限。

[离场](../evidence/fusion/departures.json)区分固定时间实验、错误起点、按标题起点对齐的真实时钟以及反馈修订。5 个巡航种子在完整起伏下均于一秒尾段出现碰撞，降至 0.4 后均未出现。逐次降低起伏的有限修复可改善这组样本，但 490043 的离场位置也漂移了约 2.36 m。不保证任意离场安全。独立 [0.7.0](../evidence/fusion/rigid.json) 用已发行归档验证 192 步受限平台、移动障碍和重放，未将它冒充上述游戏的引擎。

[层城动态探针](../evidence/fusion/citadel-rigid.json)使用导航边 n4 至 n5 的真实飞越高度和中点定位一个移动障碍。将该点和 3.2 m 半径传给 0.7.0 的 sweep，0.5 s 和 3.5 s 时畅通，2 s 时命中 ferry。仅隔离检查静止探针处的动态占用。复现命令为 node tools/fusion-rigid.js CHECKOUT NEW_JSON。

## Reproduce

Use a clean checkout of `v0.10.0-alpha.2` with Node 24, npm ci, npx playwright install chromium and local FFmpeg. Select new output paths. The Git checkout must retain LF for fixtures. Run the held split once after freezing settings. Do not optimize against it.

```sh
npm test
npm run build
node tools/licenses.js
npm audit --audit-level=high
node tools/contract-manifest.js --check
node tools/fusion-benchmark.js playtest/dev.json dev
node tools/fusion-benchmark.js playtest/held.json held
node tools/semantic-benchmark.js ../checkout-v090 playtest/comparison.json
node tools/semantic-compare.js playtest/counterfactual.json
node tools/fusion-play.js dist playtest/edit
node tools/fusion-feedback.js dist playtest/revise
node tools/soak.js dist continuous 3600 playtest/hour.json
```

For the AMD run set D3D=1 and GEOGRAPHY=1. Unset D3D to force SwiftShader. Compare mixed 120 and mixed 35 respectively on matching hardware. The local edit benchmark alternates six paired rebuilds of the same output then runs 60 edits and a burst of 20. The measured interval starts at v2w.change and ends after the worker flush and next animation frame. Graph solving and synchronous validation are excluded. See [paired results](../evidence/fusion/paired.json) and [packet and heap readings](../evidence/fusion/ui.json).

For the hosted game use [Skimmer #142](https://github.com/styayur/Skimmer-Scraper/pull/142) and see [the transport procedure](integration.md). Run stream-contact with estuary 8131 and 10000 m. Run stream-pilot with v2w091-estuary 8131 and v2w091-luminous-subterra 16838. Use BOOST_TURN=1 for silk-expanse 16838. In a clean, disposable Skimmer checkout at detached HEAD `d570d292abc00c86909fa1c418d4f0b598fd2482` only, run node tools/fusion-host.js CHECKOUT examples/fusion/basin/project.json NEW_DIST. Set FUSION_PROJECT to that same project and run node tools/stream-contact.js NEW_DIST snowmelt 8131 NEW_OUTPUT 1250. REAL_BOWL=1 enables browser time in tools/bowl-game.js. Point BOWL_FEEDBACK at the aligned results when replaying the bounded revision. Use node tools/rigid-070.js CHECKOUT NEW_JSON for the separate rigid probe.

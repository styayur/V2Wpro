# Consolidation · 验收与复现

## 版本与范围

在主线 9125c231825803f1bf3b470152cc4ec3df86e09a 开始维护。该提交包含 #20 的冻结联测。生产基线仍为 76cb29f05a2cdb1b3bdd3debadd4db4a58e6e9e3。线上 92 个文件清单与上次抓取一致，重新计算了 v0.8.0 校验单中的全部六个摘要。历史二进制、WorldIR 解释器、世界链接和 0.8.0 工程回放保留。新工程限制起飞台植被高度。工程重读保留来源生成器标识，避免旧诊断失配。

对照 [维护证据](../evidence/consolidation) 和 [上版记录](../evidence/cosmogenesis)。发行证据 ZIP 另含飞行原始 JSON、输入序列、成功及失败录像、实站截图和部署文件清单。录像用 FFmpeg 转为 H.264，不剪掉失败过程。证据中操作时间与模拟时钟分别记录。截图不代表设备兼容性或运动资格。

The baseline is the public v0.8.0 build. The fixed-step tests, live keyboard flights and V2Wpro stress tests below measure different operations. Regenerate the candidate with Node 24, npm ci, npm run build and a Chromium installation for the pinned Playwright. Set D3D=1 on a Windows hardware run, and leave it unset for SwiftShader comparison.

## 同机对照

Windows · Radeon 780M · Chromium · 1280 × 800 静态 · 960 × 600 动态。静态使用 20 帧预热、90 次强制重绘和第 86 个有序间隔。动态沿用上版 endurance.js，逐轮轮换三个世界，跨正负坐标，以 W 和空格移动 8 秒，统计每段最后至多 180 个绘制间隔，去掉第一个，最后对各段 P95 取中位数。原始时间保留小数，下面按 0.1 ms 汇报。

| Test | v0.8.0 | v0.8.1 | Conditions |
| --- | ---: | ---: | --- |
| Hardware redraw P95 | 8.7 ms | 8.5 ms | 94,560 triangles, 51 calls, native size |
| Moving P95 median | 8.5 ms | 8.5 ms | 37 legs each |
| Wall time | 304.102 s | 304.019 s | 7,995 loaded, 7,914 retired, 81 resident |
| Sampled JS high | 49,418,149 B | 38,304,072 B | Excludes GPU and worker memory |
| Mesh attribute peak | 15,267,168 B | 15,267,168 B | Position and colour only |
| SwiftShader P95 | 133.4 ms | 100.1 ms | Forced full resolution |
| SwiftShader P95 | 133.4 ms | 83.4 ms | Auto at 832 × 520 on candidate |

候选表是最初的同条件配对实验。修正树冠后的[追加运行](../evidence/consolidation/final-move.json)与小时长测同时运行，共 36 段、301.847 秒，加载 7,773、卸载 7,692，驻留 81，动态中位数仍为 8.5 ms，采样 JS 峰值 49,594,156 B。基线、首次候选和追加测试的相机越界拦截分别为 2,483、2,504 和 2,542 次，加载停顿均为零。该脚本向下飞行，持续顶住障碍的帧也计入拦截。它们不属于 Skimmer 飞机撞击。

动态改善 **0%**，未达到建议的 20%。旧记录的 23.7 ms 是不同时间的运行，不能拿来计算本轮加速。两版间隔都集中在约 120 Hz 的刷新周期，20% 改善要求 6.8 ms。渲染帧间隔会受刷新调度、驱动及系统负载影响。全分辨率软件绘制本次快约 25%，自动模式约 37%，后者减少了像素，不能当作同分辨率加速。没有删减高画质顶点。结果是同一台设备的测量，不作为其他设备的帧率保证。

[CPU 近邻对照](../evidence/consolidation/queries.json)逐次读取真实入口的净空。每组 500 次，5 组预热、20 组测量，报告排序后的第 11 组。群岛 89.2 → 54.0 ms，织野 214.5 → 29.1 ms，天井 116.9 → 86.6 ms。位置与净空累积值相同。这项微基准不替代动态 P95。

### Budget and reproduction

Two terrain workers. Prioritize nine collision tiles, then 72 visual proxies. Bound exact-size GPU reuse to four entries and 2 MiB. The renderer sleeps at rest. The original 300 s test keeps its ≤85 geometries, ≤48 MiB attributes and 81/9 coverage checks. The extended test checks residency only after pending work drains, with a 60 s timeout, ≤90 renderer geometries, ≤48 MiB live attributes, ≤2 MiB pool and <256 MiB sampled JS heap. Track worker index bytes separately. These samples cannot exclude all native allocations.

```sh
node tools/compare.js BASELINE BASELINE before.json
node tools/compare.js BASELINE dist after.json
node tools/query-bench.js BASELINE dist queries.json
node tools/endurance.js BASELINE 300 before-motion.json
node tools/endurance.js dist 300 after-motion.json
node tools/soak.js dist continuous 1800 playtest/continuous.json
node tools/soak.js dist mixed 3600 playtest/mixed.json
node tools/resilience.js dist playtest/recovery
node tools/check-migration.js BASELINE dist playtest/migration.json
node tools/sandbox-evaluate.js dist playtest/sandbox
node tools/check-worlds.js
```

BASELINE is the verified 0.8.0 site tree. Set QUALITY=full for the native-size SwiftShader trial. With D3D unset Chromium uses its software backend. Standard and extended tests track active travel separately from loading time.

The release evidence ZIP carries the two wall-clock logs in verification/long.json and verification/continuous.json. Each run identifies the exact app and worker bytes. The hour run was launched before the later canopy and inspector fixes. The independent 30-minute run uses the updated bundle. Both retain collision checks and credit movement only after recording displacement. Their intervals overlap and are not summed as a 90-minute soak.

### 真实故障与边界

- 三套旧工程由上版实际页面导出，在新页面导入、刷新后重新导出 GLB。群岛 24757、织野 507816 与天井 16838 分别保持原长度和 SHA-256。参见 [旧工程回放](../evidence/consolidation/migration.json)。Firefox 162 完成规则保存与刷新恢复，Chromium 160 完成中英文桌面和触屏仿真四组操作。

- 第一轮持续移动在 705 秒采到 72 块、近景 9 块。两次独立读数之间仍在飞行。保留 [失败记录](../evidence/consolidation/failed-residency-sample.json)，将队列和驻留数统一发布，在同一个浏览器任务中等待队列清空并采样。仍要求加载减卸载等于 81，且实际驻留等于 81。重新从零计时。
- 强制阻断 Worker，自动重启两次后人工重试恢复。通过 WEBGL_lose_context 丢失和恢复上下文，复核相机、非空帧和近景 GLB 字节。1.25 秒静止窗口新增绘制为零。另测配额耗尽、临时导出、损坏导入、分辨率、焦点与三种窗口大小。
- 8 小时浸泡未完成。共享机器并行录屏时可提交的虚拟内存曾降到 1 GiB 以下。未取得实体 iOS、Android 设备。触屏结果均为仿真。

## Cross-repository checks

Jielliuq v0.6.0 at aeb4f32d3634fa521d2eb2b1e4ff6791c41c489a, archive SHA-256 1d2501f501394562e74790c40e482bc3c78dce3a53d45a2bf958c65a504254ec. Skimmer-Scraper 0.17.0 source 84c9f6e8201387e9d1481d5391152d2a30a4057f. Its regular build retains its own engine policy. The Morphogenesis experiment ships separately. The test archive has SOURCE_REVISION.json and no .git. Neither associated checkout nor its branch, official assets or deployment was modified. The MIT runtime does not bundle Jielliuq.

```sh
# Run in a clean checkout of v0.8.1.
node -e "require('node:fs').mkdirSync('.v2w', {recursive:true})"
npm pack ./stream --pack-destination .v2w
MORPH_PROBES=1 node tools/joint.js HOST HOST/vendor/jielliuq-0.6.0.tgz .v2w/v2w-stream-0.8.1.tgz
node tools/flight-roundtrip.js HOST/dist
node tools/build-motion-trial.js HOST .v2w/trial
node tools/pilot.js HOST/dist-v2w .v2w/trial isles playtest/isles 10400
node tools/pilot.js HOST/dist-v2w .v2w/trial silk playtest/silk 10400
node tools/pilot.js HOST/dist-v2w .v2w/trial vault playtest/vault
node tools/pilot.js HOST/dist-v2w .v2w/trial return playtest/return
node tools/stream-pilot.js HOST/dist-morph celestial-archipelago 16838 playtest/stream 10300
```

Prepare the unmodified production and morph builds before the disposable harness. Use RECORD=1 for video. WEAVE=1 selects the meandering streaming case. Without WEAVE the route is a cross-column turn. SWEEP=1 widens that turn. Timing and key-release jitter affect live results.

- 正式版自动出生。接力街区 8131 保留原始 a707d4… 文件，新导出 c9aa6c… 在源坐标 [0,132,22] 起飞，接收端为 [12,132,177.5]，不填写手动坐标。65 个诊断样本，零撞击。对 issue #8 增加单独的 0.55 秒与 1 秒匀速切线余量检查。node tools/neutral-check.js tangents.json 覆盖 7 种种子、两种速度、两种起伏和三个离开位置。四组 study 边在 0.55 秒内均有净空，1 秒内每组有 7/21 的切线触碰机身。该预测不能复现中性输入下真实的速度与姿态变化，未复测所有游戏位置，问题保留。
- 固定步。实际发布的 Jielliuq 源身份、压缩包及候选生成器摘要绑定。首轮 5 种种子和 150 条路线通过。启用 MORPH_PROBES=1 扩到 29 个种子及 870 条路线后，群岛 24757 左转于第 188 步被树冠 1290 侵入安全包络。限制所有起飞台的主冠最高点不超过甲板上方 1.8 米，重新打包后 870 条全部通过，该路线最小余量 2.526 米。与 #20 的历史矩阵比较，852 条逐字段相等，18 条因几何等因素存在差异。没有将这些测试重复计数。
- 长 GLB。先过未改动的接收端解析、三角数、碰撞面和静态角色检查。隔离 Vite 构建只在实验模式为通过检查的指定摘要启用相同的 Jielliuq 运动路径，绑定候选生成器并标记 dirty。这组试验没有修改物理、操纵、诊断或碰撞规则。标准版对陌生 GLB 仍可能使用 legacy。实际游戏时钟和键盘输入，不写游戏状态，不手动推进时钟。每份报告回到制作端重算 GLB 摘要和长度。
- 群岛 16838 沿负 Z 轴位移 10,406.6 米，最长连续滑行 10,156.8 米（树冠修正后重新导入并回读）。织野 507816 沿负 X 轴位移 10,410.1 米，连续滑行 10,141.9 米。两条经过 49 块组成的静态地形，各自以空格主动脱离，零撞击。静态 GLB 不发生运行时区块卸载。初次直飞偏航撞墙，另一次入口被主机拒绝后从高空起飞。保留两者并验证旧报告无法混入新文件。
- 天井 16838 从地下穿出地表。另以中心区块 (0,-1) 的 3 × 3 近景往返，穿过两座天井，第一次拉起过晚撞击，第二次在约 20.8 秒后回到地下，零撞击。两次垂直飞行都没有贴面滑行。
- 原版实验构建流式飞行。曲线航路穿越多块，水平轨迹保守累计 10,309.2 米，约 113 秒，723 块生成、687 块退休，零撞击。高空航线不证明低空吸附。两次斜跨列测试分别在约 1,837 米和 8,291 米发生持续等待，覆盖未就绪。保留失败，不能宣称全方向长飞通过。原版流式场景使用观察器快照，GLB 样本才有原生诊断。


### Experimental tests and limits

Run node tools/corner-trial.js HOST on an installed source archive and substitute HOST/dist-corner when invoking tools/stream-pilot.js. This isolated test binds the candidate generator and prioritizes both intermediate crossing orders when two boundaries are within 0.55 seconds. The 5 × 5 collision rings then fit in a 6 × 6 square under the unchanged 41-slot limit. The original game samples prediction every 0.5 s. A diagonal sample can skip the cell entered just before a second crossing. The blocked traces show lost coverage at the first boundary. The trial is evidence for the scheduling hypothesis. Two isolated trials covered 10,310.8 m and 10,303.4 m with zero impacts. Timing, the linked generator and input jitter also vary. The original comparison and both test builds predate pruning of the launch canopy. No change has been released by the upstream host.

For the isolated rigid trial, verify the seven [Jielliuq 0.7.0-alpha.1 assets](https://github.com/styayur/Jielliuq/releases/tag/v0.7.0-alpha.1) and extract the agent ZIP outside the checkout. Install its lock, run npm start, then run node tools/rigid-probe.js AGENT proof.json here. The starter rejects the crossing on tick 75 and the scripted release reaches tick 192. A separate probe uses the real 24757 near mesh translating at 8 m/s, captures, enters GLIDING, releases at 144 and restores a byte-equivalent state at 192. This experiment does not admit arbitrary motion, deformation or streaming rigid geometry to the workshop or Skimmer.

### 证据归属

0.8.1 的测试工具沿用 MIT。使用生成的世界时，请另行核对各项素材的授权。后续版本的程序与素材适用范围见[授权说明](../LICENSING.md)。Skimmer 游戏画面、诊断和运行观测请结合 [对应源码](https://github.com/styayur/Skimmer-Scraper/tree/84c9f6e8201387e9d1481d5391152d2a30a4057f) 和 AGPL-3.0-only 条款使用。证据包内附宿主许可证和无修改上游的构建方法。实验构建标记 dirty，隔离插件源码随 V2Wpro 发布。官方 Jielliuq Agent 示例依据 [同版源码](https://github.com/styayur/Jielliuq/tree/5b3446b598d82a531770d4fb7c663eac19794fd3) 与其许可证复现。未将关联仓库的运行库编入主站。

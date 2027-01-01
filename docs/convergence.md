# Convergence 0.10 开发与验证手册

See [the SDK](sdk.md) for the static flight region, migration, replay and limits. 下文保留 Beta.1 历史数据。0.10 的接口、迁移与飞行区范围见[接入指南](sdk.md)。

## 边界与迁移

| 层次 | 实现 | 对外约定 |
| --- | --- | --- |
| 观测和认知 | src/observations.js、scene-input.js、fusion.js | 仅解码本机输入，未配准图像拒绝联合定位，启发式评分无概率解释 |
| 语义图和求解 | src/semantic.js | v2w-semantic/1，先审硬约束，联合优化须主动选择 |
| 世界编译 | src/scene.js、project.js | v2w-project/1 与 stream/index.d.ts，米制 Y 向上，原生产者身份随工程保留 |
| 增量运行 | src/incremental.js、web/stream-view.js | 同代 Worker 结果整体交换。过期任务丢弃，种子和支洞改动全量回退 |
| 几何与查询 | src/survey.js、semantic-study.js、spatial-query.js | 网格独立验证，单次验证共享缓存，禁止跨事务复用。导航 v2w-navigation/1，开放网格内外未知 |
| 反馈 | src/motion-feedback.js、web/gallery.js | v2w-leg/1 直线复核，单一对象授权，默认四个候选。洞廊修订改变既有端墙，需要人工应用 |
| 创作和 Agent | src/semantic-session.js、agent.js、agent-worker.js | v2w-revision/1 与 v2w-agent/1，请求、响应 JSON Schema 位于 schema 目录，类型见 src/agent.d.ts |

导入用 readProject 校验。旧场景可以用 migrate 转为语义图。0.9.1 保留原规则，不回填新路径。Alpha.1 可用既有语义，不能伪造较新的 lift。Alpha.2 和 Alpha.3 保留分层规则。Beta 仍用工程格式 /1。新增回放日志独立导出，不能替代原工程备份。增加必填字段、改变坐标系或写入语义须升级协议主版本。Worker 消息属于站内实现，使用相同构建清单中的应用和 Worker。不要跨版本混用。完整支持的 Schema 和世界样例路径见 contracts/manifest.json。动态刚体仍采用实验协议。

## Agent

运行 node tools/agent-example.js。SDK 依赖仓库的锁定依赖，使用 Node 24，执行 npm ci 后即可运行。宿主只为经授权的对象传 writeIds，默认只读。每个会话默认 64 次请求、6 次预览、每次重任务 5 秒。AbortSignal 中止 Worker。请求上限 16000 个 JSON 字符。响应 Schema 核查版本、修订号和成功或错误结构，方法特有结果由消费者检查。每次请求使用上次返回的 revision。禁止把模型输出或导入文本直接设为宿主权限。不得把 ticket 当作跨进程身份凭证。

读取 world.inspect、semantic.query、evidence.inspect。constraints.validate 校验语义和可编译网格。constraints.optimize 只建议平面位移，实际写入须经 world.preview，再 world.commit 或 world.rollback。可用 world.undo 与 world.redo。world.regenerate 返回重新编译的工程和几何绑定。spatial.query、navigation.inspect、motion.diagnose 只给静态诊断。project.export 得到工程与事务记录，revision.replay 重算。重放核对一致性，不证明日志由谁创建。

INVALID 为请求错误，DENIED 为授权不足，STALE 为并发、修订或票据失效，LIMIT 为预算用尽，CANCELLED 和 TIMEOUT 表示任务未完成，CONFLICT 表示几何或事务不成立，INTERNAL 表示执行环境故障。失败后先复查 world.inspect。发给 Worker 后取消或超时仍会消耗预览预算。world.inspect 和 revision.replay 的 remaining 均为会话实际可用次数。revision.replay 的 historyRemaining 仅按已记录的预览重算，不代表授权。同步预览在执行前收到取消信号时不写日志，不扣次数。只在 ok 为真且 committable 为真时使用返回的票据。

## 实验室与复现

所有命令从仓库根目录运行，Playwright Chromium、FFmpeg 和 Node 24 版本与实验记录一起存档。命令写入新的输出目录，先创建 playtest。构建后运行以下检查。

~~~powershell
node --test
node tools/contract-manifest.js --check
node tools/build.js
node tools/stamp-site.js
node tools/cognition.js playtest/cognition.json
node tools/fusion-benchmark.js playtest/replay.json all --joint
node tools/spatial-edit.js dist playtest/edit.json
node tools/feedback-legs.js dist playtest/legs
node tools/gallery-play.js dist playtest/gallery zh-CN
node tools/gallery-play.js dist playtest/english en-US
node tools/convergence-soak.js dist playtest/endurance 28800
~~~

每次浸泡使用同一个 Chromium 页面，按单调时钟累计有效运动。约每十五分钟重新载入汇流盆地，修改 n7 河宽，操作撤销和重做，导出后切至层城再重新打开，检查两条洞廊。脚本记录每个间隔、堆、缓冲、区块、帧时间与重启计数。悬挂超过 120 秒或失去运动证据即失败。正式候选需对比全部站点文件，不能用开发短测代替。

首轮长测在 900 秒后中止。第 61 段从 (2030, 780, −2675) 水平出发，复现实验在 (1546.50, 780, −3528.37) 附近记录到 18 帧碰撞拦截。新长测将定高航线设为 1250 米，保持原始地形、速度、碰撞检测和零碰撞断言，从零开始计时。它检验流式调度和资源寿命。贴面、地下与障碍复飞另测。samples.jsonl 的 wallSeconds 为累计时间，interval 为相邻采样间隔，elapsed 为单段运动实测时间。

下载 Alpha.3 证据包并解压，可从 verification/frozen 读取原 28 条软约束的输入图与 replay.mjs。核对归档摘要，检查脚本内容后，在可信的独立检出目录中用 PowerShell 复查同组数据。确认输出路径尚未使用。

```powershell
Get-Content ./verification/frozen/replay.mjs -Raw | node --input-type=module - ./verification/frozen playtest/paired.json
```

未经配准的 cross input 在当前产品入口拒绝。保留静态图用于对照，不能据此认定不同照片属于同一地点。

语义核验逐项比对重新编译后的地形规则，包括起伏、侵蚀与河道参数。仅修改雾度、光照等外观参数不改变几何。工程在规则层改动地形后可以打开，但必须恢复匹配的地形或重新编译语义图，才能基于原证据进行空间查询。

真实反馈只审查有触碰、直线、定高且能从三角面前向扫掠复核的短程记录。重放时要求旧图、参数、候选、排序和结果完全一致。建筑降高、河床拓宽、支洞延伸分别检验。优先完整硬约束和代价不增，比较局部重建范围及尺寸相对变化。尺寸变化只近似表达设计损失。没有自动美学评价。用户可拒绝提案，保留原图，或提交后撤销。

## 已部署的飞行宿主

[Skimmer-Scraper 0.18.0](https://github.com/styayur/Skimmer-Scraper/releases/tag/v0.18.0) 的 Web 和 Windows 客户端来自[同一提交](https://github.com/styayur/Skimmer-Scraper/commit/2de63391af87535e1068ff553feb0f05a7b8a67e)。[河口航道](https://styayur.github.io/Skimmer-Scraper/?theme=v2w091-estuary&seed=8131&gen=4) 等显式 v2w091- 链接采用 v2w-stream 0.9.1 和 Jielliuq 0.7.0。原九世界沿用已有身份。新链接添加 &motion=legacy 可在同一地形上切换旧运动模型。正式端没有直接载入 Beta 编辑工程。查看飞行宿主发行包中的 v0.18.0.json、原始轨迹和安装回执，可核对两个包的来源与实际运行内核。

## 早期实验与反例

Skimmer-Scraper 的消费端审查见 [#143](https://github.com/styayur/Skimmer-Scraper/pull/143)，基于 [#142](https://github.com/styayur/Skimmer-Scraper/pull/142)。以 8a4c36f 单独编译的 convergence 模式验证 0.9.1 提供器和 0.7.0 运动内核。当时的生产配置保持不变。真实离场配对使用另一个 4eb9822 游戏构建的 legacy 模式。执行以下命令时 dist 必须分别来自对应的干净构建。

~~~powershell
$env:REAL_BOWL=1
$env:EXIT_PAIRS=1
node tools/bowl-game.js playtest/pairs ../stock/dist
node tools/exit-report.js playtest/pairs playtest/exit.json
$env:REVIEW_HEAD='8a4c36f172e2f477ad00469fd6cb3fd63e887296'
$env:RECORD=1
node tools/stream-contact.js ../review-build estuary 8131 playtest/contact 10000
node tools/stream-pilot.js ../review-build v2w091-estuary 8131 playtest/flight 10000
node tools/stream-pilot.js ../review-build v2w091-luminous-subterra 8131 playtest/shaft 1000
~~~

原始 5 个巡航失败全复现。新增 5 种子，2 种速度，3 个位置，2 个操纵方向，120 对共 240 次，起伏系数均为 1。0.55 秒两组均无触盾。1 秒触盾 9 次降到 0 次，旧组 5 次，新组 4 次。切线预测小于等于 1 米余量触发抬头，40 次干预，31 次误报，0 次漏报。预测耗时中位 0.605 毫秒，P95 为 1.806 毫秒。首次离场点的配对差中位 0.565 米，P95 为 11.26 米，最大 27.80 米。差不超过 3 米的 104 对中，触盾为 8 与 0。观察到的改善限于上述辅助输入，无内核改进或通用曲面安全结论。

视觉仍采用启发式。双视图实验、动态距离与自动反馈脚本需显式调用，关闭时无需 Python、模型或远程服务。失败时保留原工程并在独立副本重试。见 [空间认知研究](spatial.md)。

另有两个修改中的地形实验未通过。一次贴面飞行累计约 806.37 米时重新捕获表面，最后总距离超过 10 千米也未通过连续性检查。另一次在 33.66 秒触盾。后续修改坡面最高抬升约 44.06 米，另有主动爬升试飞。两者都改变了条件，原失败保留在证据包 verification/historical 下。

2026-12-26 04:07:25 至 12:09:21 UTC，以 [5a49b6a](https://github.com/styayur/V2Wpro/commit/5a49b6ae672bf5c99593f9b9e1ff0c6429c3ba19) 的 Chromium 构建在 1,250 米高度验证持续运行。墙钟历时 28,916.204 秒，1,920 段有效运动各计 15 秒，32 轮编辑、96 次切换。最长采样间隔 15.369 秒。首次在 780 米高度的试验于第 61 段出现 18 帧阻挡。调整高度改变了测试条件，未证明任意地形都能安全通过。

证据包 verification/soak 内的采样和报告对应完整八小时试验。核对 build-manifest.json 中 167 个站点内容摘要，同时核对仓库提交与独立版本清单。早期两次未完成记录均另存，不拼接时长。300 秒检查只供 CI 冒烟验证。

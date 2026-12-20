# Cosmogenesis · 验收计划和风险

基线核验于 2026-12-20。V2Wpro 主线 6db8b8c（应用 0.7.0-rc.2，stream rc.7），正式 0.6.0，预发行 0.7.0-alpha.1。Pages 构建清单仍为 6517e84 / 0.5.0。主线 web/app.js 仅向 worlds.json 询问有限 WorldIR，Lab 有独立服务，stream 只提供无状态网格，缺少相机、消费者河床和资源管理。保留三条路径的解释器。

| 优先级 | 交付和判据 | 风险与处理 |
| --- | --- | --- |
| P0 | 首屏、B/E/i/Esc、三主题、11 个旧链接，双语双尺寸截图 | 旧 I/K 与手册冲突，区分组合键和单键 |
| P1 | 本地往返、损坏回退、导入边界、几何指纹、跨区和剖切 | 版本错配拒绝加载，分离渲染代理和实测碰撞 |
| P2 | 同种子重访、跨边界、长期飞行、真实下游、GLB、报告 | 发布版与候选包分测，记录失败与驱动，禁止假定动态曲面 |
| P3 | 本地素材、来源绑定、规则编译、可重复复核 | 颜色和亮度能测量，地形语义需要复核 |
| 发行 | 测试、原生 CI、CodeQL、审核、离线包、手动部署及复验 | 仅在所有门禁通过后发布 |

Pearlite727 986c4b0 / 0.8.2-rc.1（正式 0.8.1），实测台面、浮动情境菜单、居中物品栏及源码中的焦点栈、触摸和读者模式。Jielliuq 1e3549a / 0.6.0-rc.2 保留 rc.1 运动身份，正式 0.5.0。Skimmer 588611a / 0.17.0 仍绑定 stream rc.6 和多个内核。三方仅交换静态米制 Y 向上三角形、生成契约与飞行记录。引擎封装运动，游戏负责碰撞覆盖和最终裁决。已查四仓自动化与开放项，Skimmer 有依赖更新 PR #131 和问题 #70/#76/#96，V2Wpro #8 中立脱离净空仍需单独研究。其他两仓无开放项。

## 本地实测

[改版前](../evidence/cosmogenesis/before.png) · [默认世界](../evidence/cosmogenesis/desktop-zh.jpg) · [B 世界库](../evidence/cosmogenesis/desktop-zh-library.jpg) · [移动端](../evidence/cosmogenesis/mobile-zh.jpg) · [参考工程](../evidence/cosmogenesis/reference-project.json)

Chromium 160，1280 × 800，预热后连续请求 90 帧。使用同一份 Topogenesis 复核历史场景。帧间隔受调度和刷新率限制，不能等同于 GPU 耗时。新默认世界内容不同，独立列出。

| 场景 | 画布 | 三角形 / 绘制 | 780M P95 | 软件 P95 | 780M JS 堆 |
| --- | --- | --- | --- | --- | --- |
| 原历史世界 | 1152 × 448 | 9,904 / 25 | 8.5 ms | 16.7 ms | 20.4 MB |
| 新历史世界 | 1280 × 800 | 9,904 / 25 | 8.5 ms | 16.7 ms | 21.6 MB |
| 天穹群岛 | 1280 × 800 | 94,560 / 51 | 8.5 ms | 150.1 ms | 22.2 MB |

- [硬件](../evidence/cosmogenesis/hardware.json)和[软件](../evidence/cosmogenesis/performance.json)分别使用 D3D11 与 SwiftShader。后者不适合流畅漫游。[压力记录](../evidence/cosmogenesis/endurance.json)为开发中软件渲染的 303 秒实测。26 次切换和移动，共加载 5,433 块，释放 5,352 块，稳态为 9 近加 72 远，峰值区块数组 15,037,344 字节。测试允许撞到地形，检查覆盖、内存和资源释放。它不能保证任意路线无碰撞。
- Windows 本地 Node 24 测试 112 项、协议指纹 25 项通过。中英文、桌面及 Chromium 触屏仿真四组完成规则对比、存档、导入导出、检查和历史入口。[浏览器](../evidence/cosmogenesis/browser.json)和[参考创生](../evidence/cosmogenesis/reference-world.jpg)均使用实际渲染。真机 Safari 和长达数小时的浸泡未验证。
- Jielliuq 本仓测试 56 项，Skimmer 本仓通过 429 项，跳过 1 项。把两个最新候选 tarball 注入独立的 Skimmer 测试工作区后，6 项集成测试通过。[150 次固定步回放](../evidence/cosmogenesis/routes.json)覆盖三主题、五个种子、两种配置和两侧进入，包括 116 m/s。全部通过，最小记录余量 2.328 米。静态运动内核源码摘要为 `48d3a7c32430becba52173e4f27e15e3e5f3ee686e1736e1976b433553f27953`。
- 保留[自动入口撞击](../evidence/cosmogenesis/auto-flight.json)。[接力街区指定入口](../evidence/cosmogenesis/flight.json)和[天穹群岛 GLB](../evidence/cosmogenesis/stream/flight.json)通过真实游戏导入、短时飞行和原页面诊断回读，两次均无撞击，也没有持续滑行。长距离吸附、滑行和脱离结论只来自固定步回放。

## 复核与失败记录

使用 `node tools/compare.js BASELINE_DIST` 复测帧间隔，Windows 设置环境变量 D3D=1 可选择硬件。用 `node tools/sandbox-evaluate.js dist` 生成交互证据。复核跨仓时先在独立目录准备三仓的指定版本，构建 Skimmer 生产包，使用 `npm pack` 打包运动内核和 stream，再运行 `node tools/joint.js SKIMMER_DIR MOTION_TGZ STREAM_TGZ`。此命令会在指定的测试副本写入夹具。运行 `node tools/flight-roundtrip.js SKIMMER_DIST` 和同一命令加 `--stream` 复核真实导入。资产摘要以字节为准。

首次并行安装和测试期间有 Windows CLI 子进程异常退出，后以测试并发 2 复测。初版打包的 JSON 导入、历史 I 键组合冲突、离线模块 Worker、GLB 在宿主重新居中后的起飞点均已修正并回归。Skimmer 无 Git 的源快照构建需要提供原始版本文件。依赖审计在网络重试后无已知漏洞。未更新下游仓库的生产依赖。

参考输入只测量采样像素、时间和 GLB 统计，关键词、环境分布和地形映射属于程序化建议，用户文本保留为人工来源。没有模型推断、真实几何重建或自动视频航线求解。

## 发行候选复验

- [硬件压力测试](../evidence/cosmogenesis/endurance-amd.json)在 300.248 秒内切换 36 次，加载 7,743 块，释放 7,662 块，最后驻留 81 块，区块数组峰值 15,128,640 字节。移动时遇到实体会停下，命中次数按运动采样累计。
- [历史检查器](../evidence/cosmogenesis/inspector.json)在桌面与窄屏各检查 10 条航路，导出相同 GLB。修复了窄屏研究面板遮挡浮动入口，并等待教程真正切换语言后断言。所有 14 条内置链接另行逐条打开。
- 首轮 CodeQL 对媒体来源和历史字典写入提出三项告警。只向解码器传递受支持类型的本地字节，历史种子和规则写入私有副本。GitHub Advanced Security 在第二轮复检中自动解决三项讨论。
- 开工后出现的 V2Wpro #20、Skimmer #140 及 Jielliuq #12 是独立草稿。额外运行 #20 的三项接触面身份测试，均通过。再用 Skimmer c080ee4 内的 Jielliuq 0.6.0 候选包（SHA-256 为 `56621961f47f995e5b60c471e9ff3dcfca43d4bdda48ff07609ca47cd31baf82`）替换夹具的内核版本与来源断言，运行 6 项测试及 150 条路线，均通过。独立草稿保留其原有验收要求，不随本项目发布。

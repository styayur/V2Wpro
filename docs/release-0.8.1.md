# V2Wpro v0.8.1 · Consolidation / 巩固

[Current workshop · 当前站点](https://styayur.github.io/V2Wpro/) · [发行文件 / Downloads](https://github.com/styayur/V2Wpro/releases/tag/v0.8.1)

## 中文

- 接力街区的默认导出从高处安全通道出发，仍可读取和导出原始版本。拓扑研究增加 0.55 秒与 1 秒直线脱离的机身余量。它只做几何估算。
- 天穹群岛与流光织野可导出 49 块完整地形组成的河谷 GLB。E → 保存与导出提供回读选项，按字节长度与 SHA-256 核对真实诊断。天穹群岛起飞台的高树冠改为低冠，修复种子 24757 的侧向飞行阻挡。
- 保留 0.8.0 工程回放，世界库在存储紧张时优先保留工程。支持 Worker 重试、WebGL 恢复、按需绘制，以及自动、全分辨率和节能画质。
- 同机动态 P95 的对照结果没有达到 20% 改善目标。软件渲染和近邻查询有改善。真实飞行测试覆盖稳定 Jielliuq 0.6.0 的隔离 Skimmer 构建。标准游戏的陌生文件仍可能走旧内核。斜向加载停滞、刚性曲面预发行试验和未验证设备详见验收记录。

完整解压离线包，打开 Open.html。切换设备或清理浏览器前请先导出工程。旧链接和 WorldIR 仍可用。若需逐字节复查上版的旧入口，使用“历史 GLB”或下载对应版本。

## English

Relay District GLB export uses the high approach. The original is available for replay. The inspector reports geometric hull margins along a tangent at 0.55 and 1 second. Celestial Isles and Silk Expanse can export 49 physical tiles along a valley. Match the exact bytes before reading a diagnostic. Lowered crowns at transfer mesas remove a lateral obstruction at seed 24757. Archived 0.8.0 projects keep their original geometry.

The renderer recovers workers and WebGL resources, reuses bounded geometry buffers and sleeps when still. Software rendering and proximity queries improved on the test host. The 20% moving P95 goal was missed. Long imported flights used a separate test build with Jielliuq 0.6.0. Unknown files in the standard client can still select legacy motion. A cross-column streaming stall remains in the upstream experiment. The 0.7.0-alpha.1 rigid-scene test is isolated.

Extract the full ZIP and open Open.html. Export projects before clearing browser data. Verify the downloaded files with SHA256SUMS.txt and use release-manifest.json to match the exact source, package and deployment.

[验收数据与限制 / Measurements and limits](https://github.com/styayur/V2Wpro/blob/v0.8.1/docs/consolidation.md) · [中文手册](https://github.com/styayur/V2Wpro/blob/v0.8.1/docs/manual.zh-CN.md) · [Field manual](https://github.com/styayur/V2Wpro/blob/v0.8.1/docs/manual.md)

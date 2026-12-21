# V2Wpro v0.10.0-alpha.2 — Semantic Fusion / 语义融合

[独立预览 / Preview](https://styayur.github.io/V2Wpro/preview/toposemantics/) · [稳定版 / Stable](https://styayur.github.io/V2Wpro/) · [中文手册](https://github.com/styayur/V2Wpro/blob/v0.10.0-alpha.2/docs/manual.zh-CN.md) · [Field manual](https://github.com/styayur/V2Wpro/blob/v0.10.0-alpha.2/docs/manual.md) · [协议与实测 / Research](https://github.com/styayur/V2Wpro/blob/v0.10.0-alpha.2/docs/fusion.md)

## 中文

**预发行**。完整解压 offline.zip，打开 Open.html。按 B 导入 examples/fusion 下 basin 或 citadel 的 project.json。也可同时选取 meanders.jpg 和 fusion/basin.txt，从「空间语义 · Alpha」检查来源、冲突和设计坐标。按 E 打开 Genesis 修改关系，验证后可撤销、重做、对比并导出。旧版使用独立资料库，请保存原件。分享前检查素材缩略图与文件名。

- 恢复河曲专用分析。原图由 Alpha.1 的单一锚点恢复至 12 个河曲点和 2 片程序化林地。另有两张 USGS 正射影像的逐行对照。多源图合并证据，硬冲突拒绝生成。拍摄位置、真实尺度和跨镜头身份仍可能未知。
- 汇流盆地结合航拍和设计说明，连接两岸与双层支洞。层城提供错层塔楼和高架连接。125 米实飞碰撞经高度修订后复测通过。局部重建六对测量中位数 24.95 ms，全量 129.4 ms，不含同步验证。硬件分段 P99 中位数从 8.55 升至 8.60 ms。早期并发负载下单段 P99 曾达 33.4 ms。
- 34 个开放案例中 8 个文字样本独立保留。误接受 0/11，误拒绝 2/22，双图歧义例未作二分类。缺少现实实体精确率与召回率真值。21 个接受项目完成几何检查和重放。
- 真实游戏流式贴面 10.003 km 使用 Jielliuq 0.6.0 和受控走廊。汇流盆地隔离接入 1.250 km。0.7.0 单独验证受限刚体。任意离场安全、通用摄影测量、八小时浸泡及实体移动设备均未验证。
- 发行资产包括离线包、完整源码、示范世界与协议及基准素材、独立生成器、含中英文报告和失败记录的验收包、发行清单与 SHA-256 校验文件。核对 SHA256SUMS.txt 后再使用。证据包 verification 目录保存最终连续运行、Stable 与预览复验详情。

## English

**Prerelease**. Extract the entire offline ZIP and open Open.html. Press B and import either project.json under examples/fusion. Choose meanders.jpg and fusion/basin.txt together to inspect the combined plan through Spatial relationships · Alpha. Press E to reopen Genesis, validate a change, compare, undo or redo, then export. Keep the originals and inspect thumbnails and filenames before sharing.

- Restores the aerial channel analyzer. The earlier single anchor becomes 12 channel samples and two procedurally placed groves. Two USGS aerials include scan-line comparisons. Six inputs can contribute to an editable graph. Hard conflicts block generation. Scale, geolocation and cross-shot identity remain uncertain.
- Confluence Basin combines an aerial, an authored crossing and stacked galleries. Stratified Citadel connects raised buildings. A 125 m flight was repeated after correcting a blocking roof. Median local rebuild time was 24.95 ms versus 129.4 ms for a full rebuild in six pairs, excluding synchronous validation. Median hardware segment P99 rose from 8.55 to 8.60 ms. An earlier concurrent run peaked at 33.4 ms.
- The 34-case suite holds out eight text examples. False accepts were 0/11 and false rejects 2/22. One ambiguous pair had no binary label. All 21 accepted projects passed scoped geometry checks and replay. Real-world detection precision and recall remain unverified.
- The 10.003 km streaming contact flight used Jielliuq 0.6.0 on a dedicated corridor. An isolated Basin build covered 1.250 km. The separate 0.7.0 test covers bounded rigid bodies. Arbitrary departures, general photogrammetry, eight hours of continuous use and physical mobile devices remain unverified.
- Verify the archives with SHA256SUMS.txt. The source, offline build, worlds and contracts with benchmark inputs, standalone generator, evidence and release manifest are separate downloads. The evidence ZIP includes both languages, known failures and final verification logs.

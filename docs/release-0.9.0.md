# V2Wpro v0.9.0 · Geogenesis / 地貌创生

[当前站点](https://styayur.github.io/V2Wpro/) · [0.9.0 离线包 / Offline build](https://github.com/styayur/V2Wpro/releases/tag/v0.9.0) · [中文手册](https://github.com/styayur/V2Wpro/blob/v0.9.0/docs/manual.zh-CN.md) · [Field manual](https://github.com/styayur/V2Wpro/blob/v0.9.0/docs/manual.md)

## 中文

- [雪融长谷](https://styayur.github.io/V2Wpro/?world=snowmelt&seed=66107)与[铜岸港](https://styayur.github.io/V2Wpro/?world=estuary&seed=8131)共用流域、地形和生态规则。通过 E 查看湖段、支流、林带、市集、桥隧、两层暗河和地表天井。
- 通过 B 从一份河曲航拍、透视航门视频、静态 GLB 或文字生成可编辑布局。提供三个有来源的案例、可修订场景图与有预算的 Agent 生成和检查流程。
- 保留三种历史开放世界、WorldIR 1.0 / 2.0 与 0.8.0 / 0.8.1 工程。独立生成器增加 geography 入口。离线包请完整解压后打开 Open.html。
- 独立生成器包与主线源码逐文件比对。早期 Windows 候选多一个回车字节，复现时使用正式源码包或全新检出。
- 雨量和侵蚀使用近似模型。水面只显示。单图和视频分析都有适用范围，不能精确还原一般场景。三个案例的结果与失败样本可供复查。刚体扩展只经过有限平移的隔离试验。实体移动设备和八小时浸泡仍待验证。

## English

Explore Snowmelt Reach and Copper Quays. Follow branching channels through forests and settlements, inspect a section, descend through two connected galleries or cross a town through a bridge and a tunnel. The B menu now extracts spatial plans. Use E to revise anchors and compare results. A local agent workflow saves the input graph, measured candidates, rejected attempts and selected project.

The legacy stream themes, historical WorldIR files and 0.8 projects remain readable. The standalone stream archive adds a geography entry point. Water is visual and erosion approximate. Image and video analysis is limited to supported patterns. Static flight observations used an explicitly isolated consumer. The translation sidecar is experimental. Physical phone tests and eight-hour endurance remain unverified.

The stream package is checked byte for byte against the tagged sources. Repack from an unmodified source archive or a fresh checkout to preserve line endings.

Extract the full offline archive and open Open.html. Verify the six files listed in SHA256SUMS.txt and check release-manifest.json for source, deployment and host identities.

[生成机制、实景与验收范围 / Generation, captures and limitations](https://github.com/styayur/V2Wpro/blob/v0.9.0/docs/geogenesis.md) · [案例 / Examples](https://github.com/styayur/V2Wpro/tree/v0.9.0/examples/cases)

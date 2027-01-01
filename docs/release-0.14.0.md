# V2Wpro 0.14.0 · Cosmogenesis / 海陆创生

Check the [live manifest](https://styayur.github.io/V2Wpro/build-manifest.json) for the hosted version. Download an offline build only from its matching release tag.

在线版本见[构建清单](https://styayur.github.io/V2Wpro/build-manifest.json)。离线包以实际发行标签为准。

The [coastal workshop](sea-lanes.md) adds three editable regions, a flight-limited route generator, local zoning, reference-based spacing and reciprocal depth checks. Use the matching `v2w-stream` package and its `/cosmos` entry. The SDK can export a static GLB and check the designed curve. Flight in the host game uses its own traffic and contact policy.

The library first checks the 0.14 shelf, then 0.13, 0.10 and the older stable shelf. A damaged or intentionally empty shelf takes precedence over older content. Export JSON before changing browser profiles. Keep [0.13.0](https://github.com/styayur/V2Wpro/releases/tag/v0.13.0) for Tidal replay.

[海岸工作台](sea-lanes.md)增加三种海陆环境、飞行约束、局部分区、节距反演和双向深度配准。请使用同版生成包的 `/cosmos` 入口。SDK 可导出静态 GLB、检查设计曲线。动态交通和实际飞行以游戏运行结果为准。

世界库按 0.14、0.13、0.10 及更早正式版的顺序查找，首次保存写入独立的 0.14 库。空库和损坏的库保留其优先级。切换浏览器前先导出 JSON。保留原始版本用于潮门回放。

For release builds, retain the [source disclosure and historical preview procedure](release-0.13.0.md). Run `node tools/coast-play.js https://styayur.github.io/V2Wpro/ PROOF/coast` on the deployed tree in addition to the existing release checks. The packaging command takes `coast` as the evidence series. The published version and verified assets are listed in [Releases](https://github.com/styayur/V2Wpro/releases).

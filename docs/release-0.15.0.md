# V2Wpro 0.15.0 · Mnemosyne / 世界记忆

These steps require a 0.15.0 build. Check the [live manifest](https://styayur.github.io/V2Wpro/build-manifest.json) or run the [source checkout](../README.md#quick-start).

以下操作需要 0.15.0。先核对[线上版本](https://styayur.github.io/V2Wpro/build-manifest.json)，旧版用户可[从源码启动](../README.zh-CN.md)。

Start at **B → Shipwright Bay → E → Genesis**. Change the age of a district, reduce vegetation on one slope and save. Reopen the project and undo the local edit. **Flight studies** offers timed crossings and a three-pilot course experiment. **E → Tidal replay** uses the [original flight](../examples/tidal/snowmelt-original-flight.json) to identify one side of an arch and test a continuous translation of the entire rib. Compare the original and revised geometry before exporting the repair.

按 **B → 造船湾 → E → 生成规则**。改变街区年代和植被，保存后重新打开工程，试试局部撤销。飞行实验可规划交会和试飞新航路。**E → 潮汐重放** 可用[原始飞行记录](../examples/tidal/snowmelt-original-flight.json)归因到具体拱肋，求解整根拱肋的连续位移。可比较原始和修订形体，单独导出可复飞的方案。

- [Memory, passage planning and trial results / 世界记忆、航路交会与试飞结果](memory.md)
- [Local Tidal revisions / 潮汐局部修订](tidal-repair.md)
- [Older coastal rules, inverse modelling and depth / 海岸规则、反演与深度](sea-lanes.md)
- [SDK and migration / 接口与迁移](sdk.md)

## Compatibility / 兼容性

Use `v2w-stream@0.15.0` and its `/memory`, `/repair` and `/repair-tile` subpaths. The application bundles the original [Jielliuq 0.10.0 package](../vendor/README.md) for the Tidal 0.13 replay worker. The independent MIT SDK accepts an adapter supplied by the caller. Old projects and libraries retain their producing generators. Save a copy before converting a coast. Keep the atlas JSON, original Tidal trace and seed. A static GLB does not carry the playable traffic clock.

使用 0.15.0 的流式包和对应子路径。网页应用自带原始 Jielliuq 0.10.0，专用于 0.13 潮汐重放。独立 MIT 接口由调用方传入适配器。旧工程与旧世界库保留原生成器，转换旧海岸请先保存副本。请保留世界记忆 JSON、潮汐原始航迹和种子，静态 GLB 不包含交通仿真时钟。

## Validate a release / 发行验证

Keep the [0.14 checks](release-0.14.0.md), including the complete same-commit endurance log, online inspection of all public assets, the historical Tidal replay and the two static-region exports to Skimmer 0.18. Rebuild a clean release checkout, then run the additional browser exercise against the deployed root.

```sh
node tools/memory-play.js https://styayur.github.io/V2Wpro/ PROOF/memory
node -e "require('node:fs').mkdirSync('playtest', {recursive:true})"
node experiments/atlas.mjs > playtest/course-result.json
```

Use `memory` as the evidence series for `tools/package-release.py build`. After publication, compare the seven assets with the verified local directory using `tools/package-release.py verify`. Check package availability in [Releases](https://github.com/styayur/V2Wpro/releases).

保留 0.14 的既有检查，包含同提交持续运行记录、线上资产全量核验、原潮汐记录和静态飞行区复飞。按上述命令对生产根站补测世界记忆、移动交会、三种脚本试飞与拱肋修订。打包证据目录使用 `memory`，下载后核对七个资产。实际发行状态以发行页为准。

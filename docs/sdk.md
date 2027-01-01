# Convergence SDK · 接入指南

For 0.15 see [World memory](memory.md), [flight-based repair](tidal-repair.md) and [stream types](../stream/memory.d.ts). 0.15 参见[世界记忆](memory.md)、[航迹修订](tidal-repair.md)和[流式类型](../stream/memory.d.ts)。

For 0.14 use [Cosmogenesis](sea-lanes.md) and [stream types](../stream/cosmos.d.ts). The 0.10 examples below remain for earlier worlds. 0.14 的海岸生成与检查见[海陆创生接口](sea-lanes.md)。下文保留历史示例。

## Node 24

Install the unpacked source as a local dependency with `npm install ../V2Wpro-v0.10.0`. The separate 0.10.0 `v2w-stream` tarball exposes only generation and the `/flight` crossing provider. It runs without DOM or package dependencies. Use the public imports below. The stream package uses the same names under `v2w-stream` and `v2w-stream/flight`.

将源码包完整解压，以本地依赖安装。完整 SDK 的入口为 `v2wpro`。单独安装的 0.10.0 `v2w-stream` 压缩包仅提供生成器和跨越区块接口。两种生成器均使用右手坐标系，米为单位，Y 向上。近场为碰撞三角网格，远景仅用于显示。

```js
import {brief, compileSemantic, createAgent, flightRegion, spatialQuery} from 'v2wpro'
import {geography} from 'v2wpro/stream'
import {crossingTile} from 'v2wpro/flight'
const input = brief('Tower', 8131)
const {project} = compileSemantic(input)
const query = spatialQuery(project)
console.log(query.probe([110, 216, 185], 0, query.epoch))
const tile = geography('estuary', 8131, 0, 0)
const crossing = crossingTile('estuary', 8131, 0, 0)
const region = flightRegion(project)
const ask = createAgent(input)
console.log(await ask({version:'v2w-agent/1', revision:0, method:'world.inspect', params:{}}))
```

Use `generateTile` and `generateOutlook` for the three stream themes. Each 220 m cell has local coordinates. Translate by [220x, 0, 220z]. Keep seed, generator identity, rules and coordinates together. Crossing tiles add a viaduct and have a separate identity. Do not substitute them for ordinary geography. See [stream types](../stream/index.d.ts) and [SDK types](../sdk.d.ts).

三个流式地貌分别通过 generateTile 和 generateOutlook 获取近景、远景。每块边长 220 米，平移量为 [220x, 0, 220z]。缓存键须包含生成器版本、种子、规则、坐标和精度。带高架道路的 crossingTile 使用独立标识。

## Migration · 工程迁移

Check the [project envelope](../schema/project-1.json), then call readProject for the full runtime checks. It preserves generator identity for supported 0.8.x stream, 0.9.0–1 and prior 0.10 projects. WorldIR 1.0/2.0 uses the local interpreter. External assets require the CLI. Back up JSON before switching sites. Version 0.10.0-rc.1 reads the old preview library on first use. Version 0.10.0 reads the 0.9.1 library. Each writes a separate copy on save. After a conflict, export the edited file, reload and import it as a new item. The 41 Beta digests are retained, along with the 44 RC digests. Historical sidecars are rigid-region-beta.1.json and rigid-region-rc.1.json. The current experimental specimen changes only the producer version.

先检查工程外层 Schema，再调用 readProject 校验生成器、规则、来源和相机。支持 0.8.0、0.8.1 流式工程，0.9.0、0.9.1 以及历次 0.10 预发行工程。保留原生产者标识和 WorldIR 1.0、2.0 解释器，外部资产请走 CLI。0.10.0-rc.1 首次读取旧预览库，0.10.0 首次读取 0.9.1 库，分别另存。遇到其他标签页已保存的提示，请先导出，再刷新导入。41 个 Beta 摘要和 44 个 RC 摘要均可核对，刚体样例原件保存在 rigid-region-beta.1.json 和 rigid-region-rc.1.json，当前样例仅升级生产者标识。

## Editing and replay · 编辑与重放

Use [request](../schema/agent-1.json) and [response](../schema/agent-response-1.json) schemas. The host grants writeIds. Requests default to read only. Always take the next revision from the response. Only commit a committable preview with its returned ticket. A failed preview invalidates the previous ticket. AbortSignal and timeouts can consume quota without a revision. Replay validates the event history and geometry, without authenticating the author. See [example](https://github.com/styayur/V2Wpro/blob/v0.10.0/tools/agent-example.js) for rollback and explicit commit. Spatial probes require the current epoch after replace or occupy. The 40 m distance cap and unknown mesh sign are explicit. Gallery tests cover only their own swept segment and supplied obstacle windows.

默认只读，宿主通过 writeIds 授权。预览后按响应中的 revision 和 ticket 提交，拒绝或取消后重新读取状态。重放校验事件和几何，不认证作者。replace 或 occupy 后重新获取 epoch。开放网格的符号未知，距离最多报告 40 米。gallery 仅检查指定支洞及所给时间窗。视觉识别和关系推测为实验能力，低分或多候选保留为未知。指定值表示设计意图，几何成立须另行验证。

| Code | Action · 处理 |
| --- | --- |
| INVALID / DENIED | Validate input or request host scope · 检查输入或宿主授权 |
| STALE / CONFLICT | Inspect revision and geometry before another preview · 检查版本和几何冲突 |
| LIMIT / CANCELLED / TIMEOUT | Inspect remaining quota · 检查剩余额度 |
| INTERNAL | Preserve the request and last good record · 保留请求和可用记录 |
| UNSUPPORTED_REGION | Choose Estuary or Snowmelt · 改用河口或融雪 |

## Flight · 飞行

Edit **Copper Quays** or **Snowmelt Reach**. In **Save & export**, choose **Skimmer GLB**. In Skimmer 0.18.0 press U, analyze the file in Local worlds, preserve defaults and fly. Export the player diagnostic. Back in the original project select the Skimmer GLB checkbox and choose that report. Match SHA-256 and byte length before interpreting impacts. Revise a rule, export again and fly from the same entry. Keep the JSON project as the editable source.

选择河口或融雪地貌，编辑后从「保存与导出」选择「Skimmer 飞行区」。在 Skimmer 0.18.0 按 U，从本地世界载入、分析并保留默认入口。飞行后导出诊断。回到原工程，勾选按飞行区核对报告并选择文件。校验通过后根据触盾调整高度，再导出复飞。JSON 工程用于继续编辑。

The export covers the nine static cells around (0,0), a 660 m square with solid terrain, buildings and galleries. No distant proxies, liquid collision, moving geometry, live JSON import or guarantee of safe takeoff. Skimmer uses its local GLB engine. Jielliuq 0.7.0 hosts can use the identical colliders with createStaticWorld from jielliuq/three. [Static consumer](https://github.com/styayur/V2Wpro/blob/v0.10.0/tools/static-motion.js) and [browser exercise](https://github.com/styayur/V2Wpro/blob/v0.10.0/tools/region-play.js) show the two paths. Skimmer's v2w091 links retain the 0.9.1 stream and Jielliuq 0.7.0.

飞行区为原点周围九块静态地形、建筑和洞廊，边长 660 米。排除远景、水面碰撞和动态物体。仅覆盖自由飞行，不承诺任意起点安全。Skimmer 使用本地 GLB 引擎，Jielliuq 0.7.0 可独立加载相同碰撞几何。原 v2w091 路线仍使用 0.9.1 流式生成器和 Jielliuq 0.7.0。

# Mnemosyne · World memory / 世界记忆

## A district you can revisit / 留下一个街区

1. Press **B** and open Shipwright Bay, Glass Strait or Amber Heights. Select a hillside across the water. Choose **Genesis → World memory & style**. The displayed cell owns the brush. Without a selection, the panel edits the harbour entrance at (0, 0).
2. Raise **Tower height** and **Historic rooflines**. Change **Bay spacing** or **Canopy**, set the radius in cells, then apply. Move a weather slider to change sky, mist and light. A district density override takes precedence over the blended industry field. Use **Lift brush** to reveal the surrounding field.
3. Choose **Remember this cell**. Visit another area, then select a saved cell and **Visit from above**. The clock advances during directed movement. The editor records the traffic setting and time so a host can resume its simulation. The editor renders static surfaces.
4. Save the project, reload and use **Undo local** or **Redo local**. The general editor history is session-only. **Export atlas** saves a portable map. **B → Import** reads that JSON. Export a project to include its camera, sources and presentation settings. The nine-cell Skimmer GLB is a static snapshot.

从 **B** 打开造船湾、琉璃海峡或琥珀山港，点击对岸山坡，进入 **生成规则 → 世界记忆与风格**。没有选择时编辑 (0, 0) 的港口入口。调整建筑高度、历史屋顶形式、开间节距或植被覆盖，按区块设置半径，选择「应用笔刷」。局部密度覆盖工业程度的混合值。移除笔刷后恢复周围的场。天气滑块改变光、雾与天空。

按「记住此区块」，离开后从最近区块列表选择「前往俯瞰」。手动移动时推进时钟。编辑器记录时间和交通强度，游戏可读取并恢复自身模拟，编辑器展示静态表面。保存工程后重新载入，仍可使用「局部撤销」和「局部重做」。「导出世界记忆」可在 **B → 导入** 读取。需保留相机、素材来源和显示参数时请导出工程。Skimmer 飞行区 GLB 固定导出九块静态实体。

## Carry a project forward / 迁移

The first existing shelf wins, even if it is empty. The order is 0.15, 0.14, 0.13, 0.10, legacy. This build writes only to its own shelf. Keep a JSON backup before changing devices or browser profiles. The app can still regenerate 0.14 coasts with their original recipe. To try continuous fields on an older coast, choose **Create memory from this coast** and **Save a copy**. A new seed starts a new map. Applying a raw rules document that replaces district owners clears their local history. Studio undo can return to the prior project during this session.

世界库按 0.15、0.14、0.13、0.10、早期版本的顺序读取。首个已存在的库优先，包括空库。写入使用独立新库。更换设备或浏览器前请备份 JSON。0.14 海岸仍按旧配方重建。使用「由此海岸创建记忆世界」，再选「保存副本」可迁入新版。新种子开始新地图。直接用规则 JSON 替换街区归属时清空局部历史，本次会话仍可用编辑器的撤销功能返回原工程。

## Moving crossings / 移动交会

Open **Genesis → Flight studies**. **Plan a crossing** tests a moving sphere deliberately timed to intercept the fastest initial route. Edit the forecast JSON to test a different prediction. A sphere has a unique text ID, centre at time zero, constant velocity, radius, optional speed error and forecast end. Units are metres and seconds, with Y up. The generator has already adjusted the [route and bridge](sea-lanes.md) for hull size, turn radius, normal acceleration, attitude rate, reaction time and deck separation. The planner searches bounded entry times and speeds along that route. A delay starts a new passage at entry speed. Pre-entry motion is outside the claim.

打开 **生成规则 → 飞行实验 → 规划交会**。默认交会球按最快直飞时刻横穿航路。修改预测 JSON 可测试其他交通。各球设置独立标识、零时刻球心、速度、半径、可选的速度误差与预测终点，单位为米和秒，Y 向上。生成器按机体、转弯、法向加速度、姿态角速度、反应时间和贴面距离生成[航路与桥梁](sea-lanes.md)。规划器在给定航路上搜索有限速度和进入时刻。推迟进入指在新时刻以预定速度通过起点，起点前的飞行另行检查。

**Save candidate bounds** includes two separate records. `tightest.margin` is the smallest lower bound among observed intervals. A negative lower bound alone leaves the result undecided. `blockedBy` identifies an obstacle, an observed time and a negative upper bound that proves overlap. This witness can occur before a short prediction ends. The planner clips the last observed chord at `through`. Any unobserved suffix remains unknown.

「保存候选界限」保留两类记录。`tightest.margin` 是已观察区间的最小净空下界，负值不足以单独判定碰撞。`blockedBy` 则记录间距上界已为负的障碍、采样时刻和上界。即使预测提前结束，截止前已证实的碰撞仍有效。末段弦截到 `through`，此后仍为未知。

```js
import {
  makeAtlas, reviseAtlas, makeAtlasProject, flightRegion,
  crossingForecast, planPassage, runCourse, atlasIdentity
} from 'v2wpro'
const a = makeAtlas('shipyard', 8131)
const b = reviseAtlas(a, {kind: 'style', x: -1, z: 0, radius: 3, canopy: .8, age: .7})
const passage = planPassage(b, crossingForecast(b))
console.log(passage.trials[0], passage.choice)
const lesson = runCourse(b, 3)
const selected = lesson.trials.find(t => t.status === 'FINISHED')
if (selected) console.log(atlasIdentity(selected.atlas), flightRegion(makeAtlasProject(selected.atlas)).bytes.length)
```

For constant axial speed, station is linear in time. The bound on path slope sets the ratio of axial speed to total speed. On each 10 m chord let the relative centre start at **p** and change by **d** over the interval. Minimum separation occurs at the fraction clamp(−p·d / ‖d‖², 0, 1), or at zero when d vanishes. Bound the curve error by M Δz² / 8 with M bounding the second station derivative. Add the speed-error allowance through the end of the interval. Subtract both radii. Positive lower bounds throughout the static and moving checks yield **CLEAR**. A negative upper bound at one witness yields **BLOCKED**. Incomplete forecasts and unresolved overlap yield **UNKNOWN** unless another hit already proves blockage. These statements apply only to the tested candidates, the supplied spherical obstacles and the generated centreline. Manual flight, arbitrary moving bodies and alternate routes remain outside the calculation.

沿航路轴向匀速前进，纵向坐标与时间线性相关。根据航路斜率上界缩放速度。每段 10 米弦上，令相对位置初值为 p、全段增量为 d。最近点对应比例为 clamp(−p·d / ‖d‖², 0, 1)，相对静止时取零。以航路二阶导上界 M 计算插值余量 M Δz² / 8，叠加截至弦终点的速度误差累积，两球半径均计入。静态和动态净空下界均为正才判为 CLEAR。某个接触点的间距上界为负即可判为 BLOCKED。预测不足或区间仍有歧义时保留 UNKNOWN，除非已发现确定碰撞。结论限给定候选、球形预测和中线，手动驾驶、任意动态刚体及其他路线需另行验证。

## Try a course / 试飞

**Explore three courses** evaluates neutral input, a pursuit controller and a low wharf pass on new proposals. The three strategies are filled in order when the archive is empty. Further rounds rotate through them. The display reports finish, impact or unknown, travelled metres and gates. Save the runs for the proposed maps, control settings, position samples and any witness. Select a result to apply its map and keep the combined archive. The original remains available through studio undo. For the separate historical shield study see [Tidal replay](tidal-repair.md).

「试飞三轮」会在新提案上比较中性输入、航路追踪、码头低空掠过。空档案按顺序试飞，后续轮换。可导出每轮地图、控制参数、点列、进度、导引环数量和碰撞线索。选中有效结果会应用其地形并保留汇总档案。工作台可撤销。另见[潮汐历史航迹重放](tidal-repair.md)。

The scripted pilot uses 12 Hz straight chords. Each chord is tested against the resident full-detail triangle surfaces. A midpoint at distance greater than the hull radius plus half the chord length proves separation by the triangle inequality. Bisect close chords. If the first half remains undecided, test the second half for an explicit hit. Unresolved trials never populate the archive. The control bounds limit the requested transverse acceleration. The controller is a design aid with bank estimated from commanded acceleration. It does not reproduce the host's six-degree-of-freedom physics or shield response.

脚本驾驶按 12 Hz 生成弦段，使用完整近景三角面。当中点距离大于机体半径加半弦长，三角不等式保证整段不接触。靠近表面时二分，前半段无法判断仍要检查后半段的明确撞击。未知记录不进入档案。限制对象为横向加速度指令，滚转由指令估算。宿主的六自由度物理与护盾响应需在游戏内独立验证。

## Representation and limits / 数据表示与上限

- `atlasTile` uses double precision for world coordinates and emits Float32 positions relative to each cell. Cell indices range from −50,000,000 to +50,000,000 inclusive. Absolute survey coordinates stop at ±11 billion m. Project camera positions stop at ±10 billion m. Host renderers should subtract a local origin before Float32 conversion.
- `atlasIdentity` is the exact canonical configuration string. A seed and short theme key are insufficient after editing. Compare full identities before reusing a collider or replaying a recording. Use the current theme and seed for a flight record. Never insert a proposed map into an active collision scene.
- `readAtlas` validates both replay directions. It rejects edits beyond 96 district overrides, 48 style centres and 32 retained local changes. It keeps the 256 most recent distinct visits and up to 72 flight cells. Browser storage quotas still apply. Download JSON to retain older branches.
- Each style attribute uses its own compact radial weights. At normalized distance q below 1, weight is (1−q)⁴(1+4q). The unpainted field gets max(0,1−Σw). Divide by max(1,Σw). Height and fragmentation are sampled at absolute terrain vertices. Lots and façades sample district attributes. Age replaces selected roof forms using a stable rank. Object counts change discretely. Terrain and district changes regenerate both the old and new support with a halo. Visits and traffic leave collision geometry untouched.

世界坐标使用双精度，顶点以区块为原点输出 Float32。索引范围为 ±5000 万格。绝对勘测坐标上限为 ±110 亿米，工程相机坐标上限为 ±100 亿米。宿主应先减去局部原点再转低精度。缓存与重放使用 `atlasIdentity` 精确比对生成配置。请在飞行间隙切换地图，等待受影响的碰撞体更新。

读取时双向验证历史。上限为 96 个局部街区、48 个风格中心、32 步局部历史、最近 256 个不同区块、72 类飞行记录。浏览器仍有存储配额，较老分支请另存 JSON。风格属性独立混合，归一距离 q 小于 1 的权重为 (1−q)⁴(1+4q)，背景保留 max(0,1−Σw)，按 max(1,Σw) 归一化。地形顶点按绝对坐标计算抬升与破碎度，建筑按街区采样。历史屋顶使用固定地块次序逐步替换，物件数量仍离散。编辑按新旧支撑域与边缘缓冲区重建，访问和交通不改变碰撞几何。

## Trial results and boundaries / 实验与边界

Reproduce [the measurements](../evidence/memory/atlas.json) with `node experiments/atlas.mjs`. The three bundled seeds each ran 12 proposals per policy. Both arms start from the same map. Later proposals depend on earlier outcomes, so this compares complete loops. The open-loop centreline alone cannot establish that the low pass is flyable.

| Seed | Low-pass completions with count feedback | With progress feedback | First confirmed impact |
|---|---:|---:|---:|
| Shipwright Bay 8131 | 2 / 4 | 3 / 4 | 359.83 m |
| Glass Strait 56791 | 0 / 4 | 2 / 4 | 463.34 m |
| Amber Heights 66107 | 2 / 4 | 2 / 4 | 354.90 m |

The control arm reduces lateral range and speed and lengthens look-ahead as distinct failed niches accumulate. Glass Strait stalled at 927.01 m for three successive attempts. The adopted controller also attenuates the lateral and downward targets near each retained failure. Multiply by 1−0.8 exp(−τ²/2) with τ = (s + vL − sᵢ)/(2vL). Here s is accumulated distance, L is look-ahead in seconds, v is the commanded speed and sᵢ is a past failure distance. This lets a low pilot cross the earlier contact zone and try a later approach. A first implementation returned UNKNOWN for Glass Strait when one half of a chord reached the recursion limit. Probing the other half found a point within the hull radius. The regression test checks the point directly against the original triangles. Highport’s second failure moved from 1332.28 to 1322.97 m with progress feedback. The small sample cannot establish general superiority.

The 72 possible archive cells separate three pilots, three near-surface fractions, two bank bands, hit versus no hit, and two speed bands. Within a cell, prefer more gates, then favour travel and penalize contacts through 5 × gates + log(1 + distance) − log(1 + impacts). A longest-only record loses either the counterexample or the alternate policy. After 270 distinct visits, 256 were retained and the vertex, colour, span and metadata arrays matched a fresh deserialization at cell (44,123,561, −45,123,603) in each world. This is a regenerated return test. It does not simulate flying across all intervening tiles.

The default Shipwright Bay forecast gave a guaranteed collision on immediate entry. A one-second shift left 8.51 m of estimated conservative moving clearance with the same static geometry. A one-second forecast horizon remained UNKNOWN. The sphere is a synthetic crossing for sensitivity analysis. The public [Tidal trace](../examples/tidal/snowmelt-original-flight.json) tests an actual recorded contact separately.

以上三种地图每种策略运行 12 轮，各含 4 次低空尝试。对照只按已观察的失败类型数减小侧向幅度与速度并延长前瞻，琉璃海峡有三次停在 927.01 米。采用的反馈还按既往失败进度调整侧向和下降目标，系数为 1−0.8 exp(−τ²/2)，其中 τ = (s + vL − sᵢ)/(2vL)。s 是当前里程，v 为指令速度，L 是前瞻秒数，sᵢ 是过去撞击里程。该方法使琉璃海峡低空完成数由 0 增至 2，琥珀山港的第二次失败却提前约 9 米。后续地图随历史变化，比较的是完整循环。样本不足以论证普遍优越性，更不能推断真人驾驶成功率。

初版遇到前半弦接近相切就保留未知，漏掉后半弦的真实撞点。修订后在琉璃海峡 463.34 米处发现接触，测试直接以原始三角面复核。档案按策略、贴近比例、滚转、是否撞击与速度分格，仅在同格内按通过门数、里程和接触次数取舍。保留 270 次不同区块访问中的最近 256 个，三个世界在 (44123561, −45123603) 处经序列化并重新生成后逐项一致。该实验验证的是离返重建，未连续飞越其间所有区块。默认移动球为人为设计的交会压力测试，真实历史撞击另用[潮汐记录](../examples/tidal/snowmelt-original-flight.json)验证。

## Method sources / 方法来源

- [pyribs GridArchive](https://github.com/icaros-usc/pyribs/blob/master/ribs/archives/_grid_archive.py) uses discretized behaviour measures and an insertion threshold. We use bounded deterministic replacement and preserve collision cases separately. [POET and Enhanced POET](https://github.com/uber-research/poet/blob/master/poet_distributed/poet_algo.py) transfer policies between learned optimizers and filter novel environments. This small browser loop uses three scripted policies and no training service. The reference implementations carry MIT and Apache-2.0 licences respectively.
- [GCOPTER and MINCO](https://github.com/ZJU-FAST-Lab/GCOPTER/blob/main/gcopter/include/gcopter/gcopter.hpp) combine polynomial trajectories with penalties for rate and actuator constraints. For a fixed generated route the entry time and axial speed are sufficient variables here. We can bound the entire chord interval for translating spheres, without assuming an unconstrained optimizer settles. The reference code carries an MIT licence.
- [Wave Function Collapse](https://github.com/mxgmn/WaveFunctionCollapse/blob/master/Model.cs) propagates constraints between adjacent sites. Tile visitation order and an unbounded propagation frontier complicate persistent edits, so this implementation uses compact fields and absolute sampling. [Spark](https://github.com/sparkjsdev/spark) renders Gaussian splats in Three.js. Visual detail alone cannot provide the solid triangles required here. Both code repositories use MIT terms.
- [LingBot-World](https://github.com/Robbyant/lingbot-world) documents chunked causal inference with KV caching. Frame context does not provide the exact owner identity needed for undo. Its source licence is Apache-2.0. Model checkpoints, data and output terms were outside this implementation. No source, assets, weights or training data from these research projects are embedded.

参考方法包括质量多样性分格、POET 环境与策略迁移、MINCO 的多项式轨迹约束、相邻约束传播、点云渲染以及因果视频缓存。此处独立实现有界记忆、航路交会解析、接触点复核与里程反馈，未复现完整训练系统，也未捆绑这些项目的代码、资产、权重或训练集。方法组合是工程设计，未声称文献首创。

# Local arch revisions · 拱肋局部修订

Open **E → Tidal replay** on a streamed map. Load the [Snowmelt record](../examples/tidal/snowmelt-original-flight.json) or up to six complete original Tidal 0.13 records from one theme, seed and opening. Choose **Solve & replay**. A zero track offset keeps pilot motion fixed. Compare **Original** and **Candidate** for each contact. The section contains both endpoints and the closest point of the original rib. Orange marks intent, dashed green the shield response. The distance uses the entire 3D rib, while the verdict checks every recorded chord.

在流式地图按 **E → 潮汐重放**，选择[雪融实录](../examples/tidal/snowmelt-original-flight.json)或至多六条同主题、种子、开口的原始潮汐 0.13 完整航迹。航迹偏移设为零，仅调整几何。点击「求解并重放」，按接触记录比较「原始」与「候选」。剖面经过两个终点和原拱肋最近点，橙色为意图，绿色虚线为护盾响应。距离按完整三维拱肋计算，结论按全程弦段复核。

**Apply to Tidal and save locally** rebuilds the edited lofts in a separate Tidal document. Inspect the changed cells from above. Undo and redo survive reload. A fresh edit replaces the redo branch. The browser retains the latest eight plans and no input recordings. The GLB contains a static strip from spawn to the edited cells. Moving decks require the local repair JSON in Skimmer. The geography project behind the panel is unchanged. Use the unmodified recipe in Skimmer to undo.

「应用到潮汐并本地保存」会在独立潮汐文档中重建拱肋。可按区块俯视，每次撤销和重做都会保留，另行应用将替换重做分支。浏览器只保留最近八个方案，不保存原始轨迹。GLB 导出从出生点到修订区块的静态航廊。要复现移动甲板，请在 Skimmer 导入局部修订 JSON。背景中的地理工程保持不变。在 Skimmer 中重新选择原配方即可撤销。

For a real reflight, select the single returned `v2w-tidal-flight/2` log in the same panel. The worker validates the embedded patch, theme, seed, explicit opening, generator `v2w-stream/0.15.0`, adapter `jielliuq/0.10.0` and complete recording. It rechecks the edited geometry and moving decks once. It cannot widen the opening or feed a patched flight to the original solver. A hit without reproduced intent stays **UNKNOWN**. A **NO_CONTACT** result covers only the observed chords. For a standalone check use `node tools/tidal-feedback.js node_modules/jielliuq/dist/three.js flight.json`.

将 Skimmer 返回的一条 `v2w-tidal-flight/2` 记录单独载入同一面板。工作线程核对补丁、主题、种子、显式开口、生成器、历史运动适配器和记录完整性，仅在修订后的几何和移动甲板上复核一次。不会扩大开口，也不能将重飞数据当作原始求解输入。无法复现的撞击保留为 **UNKNOWN**。**NO_CONTACT** 的范围限于已记录弦段。

## Solver and limits / 求解与边界

Call `repairTidalFlights([log], ChunkedWorldAdapter, {margin: .12})` from the stream package's `/repair` entry with the historical Jielliuq 0.10 adapter. The SDK retains a 0.02 m default for comparison. The editor requests 0.12 m, editable from 0.005 to 0.5 m. These are design tolerances. There is no empirical distribution of player tracking noise. Parse patches using `parseTidalRepair(data, theme, seed)` and render via `repairedTidalTile(theme, seed, x, z, far, repair)` from `/repair-tile`.

For owner displacement d, track offset u and smoothstep fade w over the first two seconds, solve the local plane inequalities

```text
n · (p + w u − q − d) ≥ r + margin + guard
J = Σ(dx² + liftCost dy²) + steeringCost Σ‖u‖²
```

Both endpoints use the original witness q and outward normal n of the current cut. With cost matrix W the dual projection advances along W⁻¹n, dividing the positive residual by nᵀW⁻¹n and allowing a previously active multiplier to decrease to zero. A larger vertical cost discourages changes to the arch silhouette. The default costs are 1.5 and 1. Rigid lofts move at most 4 m sideways and 3 m vertically. Neighbour differences are bounded and the two inner tip centre coordinates stay at least 4 m apart in X. These conditions preserve loft thickness and ordering, with no structural-load claim.

An oblique edge can give a nearly axial normal. If the plane system fails, cap the requested step in XY at 0.35 m and remeasure the normal. Search cleared rays in cost-normalized coordinates and contract surplus translations independently. A temporary 0.1 mm guard reduces Float32 rounding errors. Rebuild the actual mesh before the final pass. Sweeping with radius r + margin bounds any chordwise position perturbation of norm at most margin by the triangle inequality. Fleet interpolation adds 0.02 mm from a maximum acceleration of about 2.04 m/s² divided by 8 × 120². A separate test challenges another 0.05 m and records the first failing chord.

Only **REPAIRED** exports a world-only retry. **GUIDANCE** needs the changed trajectory, with no assertion of dynamic feasibility. Ambiguous owners, decks, missing intent, unsupported logs or unresolved bounds prevent application. The solver checks surfaces inside the recorded corridor. It cannot certify solid interiors, subsequent control inputs or a global optimum.

每个接触约束同时约束弦段两端。目标函数给升降额外权重，抑制轮廓变化，并独立计价航迹偏移。只平移整根拱肋，水平上限 4 米、垂直上限 3 米，限制相邻拱肋的差动并保留内侧拱尖间距。近轴向法向可令一次切平面求解无解，改用至多 35 厘米的小步推进、重算法向，再在加权坐标中旋转和独立收缩。最终按重建后的单精度网格逐弦扫掠，机体与意图都增加所选余量。通过三角不等式，余量覆盖同等范数的位置扰动。移动甲板另加弦内插值误差上界，再用额外 5 厘米压力测试定位首个失守弦段。仅 **REPAIRED** 可直接导出修订。**GUIDANCE** 要求改变轨迹，未证明动力学可执行。无法归因、缺少意图或无法分离时保留原世界。

## Reproduction / 复现

Use [the 0.13 evidence ZIP](https://github.com/styayur/V2Wpro/releases/tag/v0.13.0) with SHA-256 `3a5730c358cbcbaecfe185d39f89abffc03eea516d94fd864f9774d0d3235bc7`. Run `npm ci` in this checkout. Extract the evidence archive to a fresh directory. If its `verification` folder is under `playtest/evidence`, run the command below. Adjust the directory to match your extraction.

在源码根目录运行 `npm ci`，将证据包解到新目录。把下方第一个参数改为实际的航迹目录。

```sh
node experiments/repair-tidal.mjs playtest/evidence/verification/tidal node_modules/jielliuq/dist/three.js
```

The historical 2 cm unweighted translations were (1.858, −0.201) and (1.037, −0.104) m. The new weighted world-only solutions follow.

| 记录 / Flight | Tick | 2 cm Δx, Δy (m) | 12 cm Δx, Δy (m) | 50 cm Δx, Δy (m) |
|---|---:|---:|---:|---:|
| Snowmelt | 589 | 1.861, −0.134 | 2.096, −0.151 | 2.819, −0.203 |
| Estuary | 593 | 1.038, −0.069 | 1.281, −0.085 | 2.015, −0.153 |

Snowmelt's intended endpoint started at 2.748 m from the rib with a 3.260 m shield. An inward 3 cm displacement breached the 2 cm result. The 12 cm design reached 3.380 m and passed the same perturbation. Its 17 cm challenge still hit tick 589. On Estuary the 50 cm one-step proposal failed. Capped advances yielded a feasible objective of 7.621, then angular refinement reduced it to 4.094. A synthetic second approach on the opposite bank moved two ribs while retaining the original global opening. The tests distinguish these counterfactuals from executed flights.

雪融意图终点原距拱肋 2.748 米，护盾半径 3.260 米。向拱肋偏移 3 厘米会穿过原 2 厘米余量，编辑器的 12 厘米方案达到 3.380 米并通过同一扰动，17 厘米压力测试仍在第 589 帧接触。河口 50 厘米方案的初次切平面不可行，小步推进后目标值 7.621，旋转收缩降至 4.094。对岸第二条合成航迹验证双拱肋修订。以上均为历史重放和反事实扰动，新的实飞记录需另行核验。

[EGO-Planner](https://github.com/ZJU-FAST-Lab/ego-planner/blob/master/src/planner/bspline_opt/src/bspline_optimizer.cpp) relates obstacle gradients to local clearance deficits. [GCOPTER](https://github.com/ZJU-FAST-Lab/GCOPTER/blob/main/gcopter/include/gcopter/gcopter.hpp) separates position, rate and thrust costs. Here a finite weighted projection is followed by exact host-adapter replay, with no B-spline code or source assets incorporated.

# Local arch revisions · 拱肋局部修订

Open **E → Tidal replay** on a streamed world. Choose the [recorded Snowmelt flight](../examples/tidal/snowmelt-original-flight.json) and click **Solve & replay**. Leave the permitted track offset at zero for a world-only correction. The cut contains both recorded endpoints and the nearest point on the original rib. Compare **Original** and **Candidate**. Orange shows the requested endpoint and dashed green shows its measured outcome. The distance uses the full 3D rib. The replay checks motion over the entire chord. Save the analysis and, only when available, the local repair JSON. The solver leaves the open project untouched. To undo in a host, return to the original opening and remove the revision.

在流式世界中按 **E → 潮汐重放**，选择[雪融原始记录](../examples/tidal/snowmelt-original-flight.json)并「求解并重放」。偏移量为零时只修改世界。对比「原始」与「候选」，剖面通过两个终点及原拱肋的最近点。橙色表示预期终点，绿色虚线表示实测结果。距离按完整三维网格计算，整段接触以重放为准。可保存分析结果，满足条件时另存局部修订 JSON。求解不会覆盖当前工程。宿主端恢复原开口、取消该修订即可撤销。

Use `repairTidalFlights([log], ChunkedWorldAdapter)` from the stream package's
`/repair` entry and the original Jielliuq 0.10 adapter. One to six complete
0.13 logs may constrain a single seeded Tidal world. Keep the input file
and world. `parseTidalRepair(data, theme, seed)` returns a validated copy or
null. Pass a copy to `repairedTidalTile(theme, seed, x, z, far, repair)`
from `/repair-tile`. Selecting the original recipe undoes all changes.

Every reported hit must reproduce on the original swept sphere. A moving
deck, an ambiguous owner, a crossing or an unrecorded shield intent prevents
a revision. The solver only translates attributed ribs in the XY plane, at
most 4 m sideways and 3 m vertically. Signed translations preserve each
loft's thickness. At each contact with normal n, the linear constraints
require n·(p + w u − q − d) ≥ r + margin at both chord ends. Here q is the
original surface witness, d the shift of its owner and u an optional track
offset, faded in with smoothstep over the first two seconds. Dual coordinate
updates minimise the sum of squared translations and offsets under the
accumulated constraints. Repeated swept tests discover other active faces.
A line search on the affected lofts reduces tangent overestimation. The
whole scene is rechecked at the original hull and shield radii, including
both the intended and corrected endpoints. Only REPAIRED qualifies for a
world-only retry. GUIDANCE is a counterfactual geometric trajectory, not an
executed flight or a steering controller. Surface tests do not certify solid
interiors, the unobserved future, or global optimality.

在同一主题、种子和初始开口下，输入 1 至 6 条完整的 0.13 航迹。按历史版本复核每次
碰撞，区分意图、实际结果与护盾修正。只有明确归属于拱肋的碰撞可以修改。桥面、
动态甲板、缺失意图和混合归因均保留原世界。求解器用接触法平面约束每根拱肋的
横移、升降和可选的航迹偏移，以总平方位移为目标，局部重建后逐弦复核。
选择原始配方即可撤销。GUIDANCE 必须改变轨迹才能使用，不能据此把世界标为已修复。
新飞行须重新检查，不能外推未观测的几何或未来碰撞。

The reproducible inputs are in [the 0.13 evidence ZIP](https://github.com/styayur/V2Wpro/releases/tag/v0.13.0)
with SHA-256 `3a5730c358cbcbaecfe185d39f89abffc03eea516d94fd864f9774d0d3235bc7`.
Run `node experiments/repair-tidal.mjs <verification/tidal> <jielliuq/dist/three.js>`.
The original contacts at ticks 589 and 593 required one right rib each.
In the world-only test, shifts in metres were (1.858, −0.201) and
(1.037, −0.104). Both left the global opening unchanged. A synthetic
second flight against the opposite rib required a second local translation.

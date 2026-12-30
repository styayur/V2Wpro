# Cosmogenesis · Coastal flight / 海岸飞行

## Edit and fly

Press **B** and choose Shipwright Bay (`shipyard`), Glass Strait (`strait`) or Amber Heights (`highport`). Click a quay, choose **Genesis** and move the district slider. Only its 220 m cell changes. Use **Before**, **Undo** or **Restore local density** to inspect the effect. Under **Aircraft & turn limits**, change the design speed and check the route again. Preview camera controls are separate. **E → View → Fly** starts on the centreline. **West lane** visits the shipping channel. **Inspector → Main routes** shows the intended path. **Save & export → Skimmer GLB** builds the nine solid origin cells at full detail. **Near GLB** uses the current camera region. Export the JSON to keep editable rules and evidence.

按 **B** 进入造船湾、琉璃海峡或琥珀山港。点选码头，打开「生成规则」调整街区密度。只重建选中的 220 米区块。可对照前后、撤销或还原局部密度。在「飞行器与转弯限制」调整设计速度，重新检查航路。相机预览参数独立。**E → 观察方式 → 第一人称** 从中线起飞，「西侧航道」进入船道。「检查器 → 主航路」显示意图线。「保存与导出 → Skimmer 飞行区」导出原点周围九个完整物理块。近景 GLB 使用相机所在区域。保存 JSON 以便继续编辑。

## Derive editable rules / 反推规则

Use **B → From references → Infer coast rules**. Try “shipyard pitch 28” or use one local image, video, GLB, semantic scene, inferred `.depth.json` or point cloud. A cloud is a JSON object with `format` = `v2w-points/1`, `units` = `metres` and `points` containing 24 to 65,536 signed [X,Y,Z] triples with Y up. Include floor samples. Check the proposed spacing, edit it, build, then revisit Genesis. Declared scale is a claim of the source. Image and monocular depth proposals use design units. A gap in a row has no safety or occupancy meaning.

按 **B → 从素材生成 → 反演海岸规则**。可输入「船厂，节距 28」，也可用一份本地图片、视频、GLB、语义图、估计深度或点云。点云 JSON 的 `format` 为 `v2w-points/1`，`units` 为 `metres`，`points` 是 24 至 65,536 个 [X,Y,Z] 三元组，Y 向上。请包含地面采样。核实节距后生成，在「生成规则」继续调整。文件声明的米制需要复核。图像及单目深度仅提供设计尺度。队列缺口的占用与安全性均未知。

For multiple inferred depths, first run the offline command below with Python, OpenCV, NumPy and Pillow. Select the two depth files and the resulting `.pairs.json` together in **Spatial relationships**. File order is irrelevant. Each pair names the depth bytes by SHA-256. Unresolved poses add no patch support. The old single-view flow and [CLI](autogenesis.md) remain available.

多视角输入可用 Python、OpenCV、NumPy 和 Pillow 执行下方命令。将两份深度及 `.pairs.json` 同时导入「空间关系」。程序按深度文件摘要配对，无法解算的视角不会增加面片支持。

```sh
python tools/register-rgbd.py ref.jpg ref.depth.json next.jpg next.depth.json > next.pairs.json
node tools/depth-views.js ref.depth.json next.depth.json next.pairs.json
```

## SDK and geometry / 接口与几何

```js
import {makeProject, surveyCoast, flightRegion, inferCoast} from 'v2wpro'
import {cosmosPath, cosmosTile} from 'v2wpro/cosmos'
const rules = {designSpeed: 116, hull: 3.2, reaction: .45}
const p = makeProject('shipyard', 8131, 'Shipwright Bay', rules)
const center = cosmosPath(p.theme, p.seed, rules)
console.log(center(180), surveyCoast(p), flightRegion(p).bytes.length)
console.log(cosmosTile(p.theme, p.seed, 0, 0, false, rules).lots)
console.log(inferCoast({text: 'mountain harbour pitch 34'}).project)
```

`v2w-stream/cosmos` exposes the same tile and alignment API without the editor. Pass geometric rules to the tile API. `makeProject` adds separate preview controls. Do not pass its combined settings directly to the generator. The SDK rejects coordinates outside ±50,000,000 cells. Vertex buffers are local Float32 and origins use JavaScript numbers. The browser camera and host determine the usable precision of a distant scene.

独立包 `v2w-stream/cosmos` 提供相同生成接口。区块接口使用纯几何参数，完整工程另含相机和光照配置。区块索引绝对值上限为五千万。局部顶点使用 Float32，绝对原点使用双精度。远距离显示精度还取决于宿主和相机。

The coast uses analytic folds, tributary catchments and sediment fans. Proximity to water and local slope influence planting and construction. Runoff and population pressure are normalized design fields. No conservation law or physical timescale is implied. Capping the dock height field at 3 m stopped sediment growing through the 6.7 m apron observed in flight.

海岸地形由断层褶皱、支流与河口冲积扇共同决定。坡度及靠港条件影响建造，水热和海拔影响植被。径流及聚落压力是设计量，未模拟水量守恒或真实时间。实飞发现河口沉积穿进码头，已在码头范围把地形上界限制在 3 米，低于 6.7 米的台面。

For a route r(z) = (x(z), y(z), z) the unit longitudinal derivative gives κ ≤ ‖r″‖. Bound each harmonic by amplitude times squared frequency. The combined bound M must satisfy M ≤ min(1/R, a/v², ω/v). The deck and overhead opening reserve a normal displacement of Mv²T²/2 during reaction time T. If width would intrude on the west lane, bisect the bend amplitude with frequency fixed. Both lateral excursion and reserve increase monotonically. This is a design constraint for constant speed and an initially aligned tangent. It cannot certify a pilot's yaw error.

航线 r(z)=(x(z),y(z),z) 纵向导数恒为 1，曲率不超过二阶导数范数。按每项振幅乘频率平方求得上界 M，限制 M≤min(1/R, a/v², ω/v)。反应时间 T 内按 Mv²T²/2 预留偏移。若会侵入西侧航道，固定频率，二分缩减水平弯幅。该推导针对匀速且初始沿切线的运动，实际偏航需另验。

`surveyCoast` checks a 2,640 m Z span using actual near triangles. A midpoint sphere grows by half its chord length plus MΔz²/8 for curve interpolation. Under seed 8131 the nominal path has about 5.06 m conservative margin. With 180 m/s, a 6 m body, 1.2 s reaction time, 32 m/s² acceleration, 60 m turn radius, 1 rad/s turn rate and 5 m requested separation, the deck drops to the 8 m minimum and the margin is about 1.27 m. These are lower bounds for the designed static curve. Human steering, other routes and host traffic remain unverified.

`surveyCoast` 对真实近景三角形核查纵向 2,640 米的路径。用半段弦长与 MΔz²/8 共同扩大中点球，分别覆盖弦段及曲线插值误差。种子 8131 的默认中线保守余量约 5.06 米。180 米/秒、球半径 6 米、反应时间 1.2 秒、加速度 32 米/秒²、转弯半径 60 米、角速度 1 弧度/秒、请求贴面高度 5 米时，实际分离至少 8 米，保守余量约 1.27 米。只核查设计曲线与静态网格。

## Inverse experiments / 反演实验

A point-cloud footprint uses connected two-metre columns above a robust floor estimate. Similar-height components vote for distinct integer sites along pairwise displacement hypotheses. Regression against the occupied indices refines both pitch and axis. Competing pitches remain unknown. A synthetic rotated row with one missing element and one outlier recovered a 30 m period and direction (0.6, 0.8). Two equally supported 22 m and 34 m rows abstained. Nearby connected buildings, sparse ground, rotations out of plane and occlusion remain difficult.

点云按地面高度分位数筛选，再对两米网格做连通分量分析。相近高度的几何单元对候选位移向量投票，每个整数格位只接纳一个观测。对已占格位回归方向与节距。有缺口及干扰物的旋转队列恢复出节距 30 米、方向 (0.6, 0.8)。支持量相同的 22 米和 34 米候选保留未知。相连建筑、地面样本不足、立面倾斜和遮挡仍是难点。

Jointly fitting scale and translation previously accepted a 0.128 m error on a 0.12 m shift. The revised offline path separates pose from depth scale. Solve each camera's PnP independently without the other camera's depths. Compare optical depth ratios in both directions and test withheld rays before using a scale correction. Reject flat support, weak parallax, conflicting scale, rotation closure above 0.35° or translation closure above 0.5% of median depth. Keep the original rigid fit and mutual depth tests after correction. Scale changes below 1% retain the fixed-scale path. Even on acceptance the metric scale stays unknown.

旧的联合尺度与平移拟合曾在 0.12 米横移下接受 0.128 米误差。现以双向独立 PnP 分离姿态与尺度。各方向只读一侧深度，比较双向光轴深度比例，并用留出的像素验证。拒绝近共面样本、弱视差、比例冲突、旋转闭合误差超过 0.35° 或平移闭合误差超过中位深度 0.5% 的结果。校正后仍须通过原有刚体共识和双向深度检查。倍率变化小于 1% 时沿用固定尺度，绝对比例仍未知。

```sh
python experiments/coast-registration.py > pairs.jsonl
node experiments/register-room.mjs pairs.jsonl
node --test test/coast.test.js test/coast-inverse.test.js
npm run build
node tools/coast-play.js dist playtest/coast
```

In the [controlled room](../evidence/coast/registration.json) with three lateral displacements and injected depth multipliers 0.91 or 1.09, the fixed-scale estimator accepted 0/6. The corrected path accepted 6/6 with maximum position error below 8 mm. Both rejected all three split-scale controls. This experiment uses analytic depths. It does not revise the earlier [MoGe result](frontier-research.md) of one accepted pose out of six.

同一解析房间三个横移、另一个视角人为乘 0.91 或 1.09。固定尺度接受 0/6，校正方案接受 6/6，最大位置误差小于 8 毫米。两者均拒绝三组左右半幅相反漂移的对照。这里只验证全局尺度漂移。历史 MoGe 估计输入 1/6 的记录保留，尚无重新推断结果。

[Infinigen](https://github.com/princeton-vl/infinigen) motivated composition from local rules. [TEASER++](https://github.com/MIT-SPARK/TEASER-plusplus) separates scale, rotation and translation with invariant measurements. This implementation uses reciprocal optical rays and OpenCV for optional offline PnP. It does not claim TEASER's certification. [HunyuanWorld](https://github.com/Tencent-Hunyuan/HunyuanWorld-1.0) uses layered panoramic reconstruction under a separate community licence. [MoGe](https://github.com/microsoft/MoGe) now describes sparse volumetric refinement in MoGe-3. Its weights and training data have separate conditions. No model code, weights, datasets or third-party generated assets from these projects are redistributed.

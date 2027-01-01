# Cosmogenesis · Coastal flight / 海岸飞行

## Edit and fly

Press **B** and choose Shipwright Bay (`shipyard`), Glass Strait (`strait`) or Amber Heights (`highport`). Click a quay, choose **Genesis** and move the district slider. Only its 220 m cell changes. Use **Before**, **Undo** or **Restore local density** to inspect the effect. Under **Aircraft & turn limits**, change the design speed and check the route again. Preview camera controls are separate. **E → View → Fly** starts on the centreline. **West lane** visits the shipping channel. **Inspector → Main routes** shows the intended path. **Save & export → Skimmer GLB** builds the nine solid origin cells at full detail. **Near GLB** uses the current camera region. Export the JSON to keep editable rules and evidence.

按 **B** 进入造船湾、琉璃海峡或琥珀山港。点选码头，打开「生成规则」调整街区密度。只重建选中的 220 米区块。可对照前后、撤销或还原局部密度。在「飞行器与转弯限制」调整设计速度，重新检查航路。相机预览参数独立。**E → 观察方式 → 第一人称** 从中线起飞，「西侧航道」进入船道。「检查器 → 主航路」显示意图线。「保存与导出 → Skimmer 飞行区」导出原点周围九个完整物理块。近景 GLB 使用相机所在区域。保存 JSON 以便继续编辑。

## Derive editable rules / 反推规则

Use **B → From references → Infer coast rules**. Try “shipyard pitch 28” or use one local image, video, GLB, semantic scene, inferred `.depth.json`, [registered views](#regional-depth) or a point cloud. A cloud is a JSON object with `format` = `v2w-points/1`, `units` = `metres` and `points` containing 24 to 65,536 signed [X,Y,Z] triples with Y up. Include floor samples. Check the proposed spacing, edit it, build, then revisit Genesis. Declared scale is a claim of the source. Image and monocular depth proposals use design units. A gap in a row has no safety or occupancy meaning.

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

A point-cloud footprint uses connected two-metre columns above a robust floor estimate. Similar-height components vote for distinct integer sites along pairwise displacement hypotheses. Regression against the occupied indices refines both pitch and axis. Competing pitches remain unknown. A synthetic rotated row with one missing element and one outlier recovered a 30 m period and direction (0.6, 0.8). Two equally supported 22 m and 34 m rows abstained. In 0.15 both pitches remain available as editable alternatives. Nearby connected buildings, sparse ground, rotations out of plane and occlusion remain difficult.

0.15 可保留两种候选节距并分别编辑。点云按地面高度分位数筛选，再对两米网格做连通分量分析。相近高度的几何单元对候选位移向量投票，每个整数格位只接纳一个观测。对已占格位回归方向与节距。有缺口及干扰物的旋转队列恢复出节距 30 米、方向 (0.6, 0.8)。支持量相同的 22 米和 34 米候选保留未知。相连建筑、地面样本不足、立面倾斜和遮挡仍是难点。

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

## Mnemosyne catchments / 流域开发

On a memory coast use **Genesis → Develop a watershed**. The brush follows the selected cell. Change its extent, season or uplift and reapply. A winter brush reduces rainfall, the growing season and tree cover. The inspector reports local rainfall, runoff and sources of terrain change. Use **Undo local** to compare. The following example uses this checkout. In a standalone 0.15.0 stream installation, import from `v2w-stream/memory` instead. The atlas JSON stores the brush. Visits and clock changes leave the collision surface fixed.

在带世界记忆的海岸点击地表，选择 **生成规则 → 开发流域**。笔刷可控制影响半径、开发强度、季节和抬升。「检查器」可读出降水、上游汇流与地形交换量。局部撤销、重做和世界记忆导出均保留笔刷。时钟和访问记录不会改变碰撞体。下例使用本仓库入口，单独安装 0.15.0 流式包时请从 `v2w-stream/memory` 导入。

```js
import {makeAtlas,reviseAtlas,atlasSurvey,atlasTile} from 'v2wpro/memory'
const a=makeAtlas('highport',8131)
const b=reviseAtlas(a,{kind:'style',x:0,z:0,radius:8,watershed:1,season:.65})
console.log(atlasSurvey(b,330,110).basin,atlasTile(b,2,0).details)
```

The 55 m lattice chooses the steepest downhill neighbour including diagonals. On a closed depression the flow stops. Start with precipitation P from season, wind exposure and rain over land. Iterate Q(t+1) = P + 0.93 Σ Q(t) on upstream edges for four steps. The design incision is min(14, 4.5 √Q max(0,S−0.035)^0.8) with slope S. Sediment settles at a drop in gradient. Neighbouring slopes exchange an antisymmetric talus term above grade 0.67. Interpolate the change at 10 m mesh samples. The shore mask protects the apron. The local cache is discarded after a tile. These terms approximate one design epoch, without global conservation or calibrated time.

55 米格点按最陡下降方向汇流，封闭洼地为终点。根据风向和季节估计降水，向上游追溯四步，按坡度与流量估计下切，落差减缓处沉积，陡坡间交换松散物质。10 米网格插值并避开码头和主航道。每块独立释放暂存数据。有限汇流和局部沉积仅表现一次设计阶段，未模拟全流域守恒或真实历时。

The freight line first searches increasing distance from the tram, pricing slope, wet banks, cuts, turns and unserved demand. A second pass rewards nearby growth. The lower envelope of cones of slope 0.14 sets an upper bound on longitudinal grade. Targets are clamped to the reach of both shared sockets before the two sweeps, so neither endpoint can move. Deep cuts receive covered spans. Abutments and parcels use the edited profile. This does not establish vehicle dynamics, headroom for arbitrary vehicles or flight clearance inside a gallery.

货运支路按离轨道的横向距离逐列求解，代价包括坡度、湿地、挖填、转向和未满足需求。第二轮考虑沿线增长。第一版直接贴地导致山地路段过陡。现在把目标高程限制在两端可达范围内，两次扫描求斜率 0.14 的锥函数下包络，保留共享端点，深挖段加盖。未核验车辆动力学、任意车高及洞内飞行净空。运行 `node --test test/catchment.test.js` 可复核转向、坡度、季节、冷热加载与导出。

The [Landlab D8 direction rule](https://github.com/landlab/landlab/blob/master/src/landlab/components/flow_director/flow_director_d8.py) and [stream-power formula](https://github.com/landlab/landlab/blob/master/src/landlab/components/stream_power/stream_power.py) informed the design. The upstream project uses the [MIT licence](https://github.com/landlab/landlab/blob/master/LICENSE.md). No Landlab implementation or data is shipped.

<a id="regional-depth"></a>
## Depth seams and smooth drift / 分区尺度与连续漂移

Select both `.depth.json` files and their `.pairs.json` in **B → From references**. Choose **Spatial relationships** to edit patch positions or **Infer coast rules** to construct a coast using only patches supported by another camera. Change the bay spacing before building. Where row fits tie, compare the proposed pitches. The project keeps the reference hashes. Missing sites and the absolute scale stay unknown.

在 **B → 从素材生成** 同时选择两份深度和对应的配准文件。「空间关系」可编辑面片位置，「反演海岸规则」只用双向支持的深度面片生成海岸设计。生成前可修改开间节距。多种节距同时成立时保留候选。项目保留来源摘要，缺口和绝对比例仍未知。

1. Estimate a reference-to-target pose from reference depths and image matches. For optical depths define ℓᵢ = log((R aᵢ + t)ᶻ / bᵢᶻ). A single scale can fit the textured foreground while corrupting a sparse facade.
2. Propose horizontal or vertical jumps with at least 55% scanline support. Estimate regional medians of ℓ. Compare the equal-region mean of min(0.03, |ℓᵢ − median|) against the better single-region median applied to both. Require a twofold reduction and verify that the measured depth discontinuity cancels.
3. Refit the reverse pose with corrected rays. Four spatially interleaved folds hold out 8×8 pixel blocks. Require identical cuts, less than or equal to 1% log-scale spread, at least 70% out-of-fold verification in **each** region, and the same rotation and translation closure limits as the single-scale path. Retain the original rigid consensus and mutual projection tests. The browser rechecks the seam on the original depth bytes and applies one correction before extracting patches.

用参考侧深度估计位姿，按光轴深度对数比拟合分区尺度。先找跨多条扫描线的深度跳变，再检验校正后能否消除跳变。最初按特征数分区，纹理稀疏侧仅有 52/505 个特征时会被统一尺度淹没。现在两区等权，按 8×8 像素块做四折交叉验证。两区分别要求至少 70% 的留出点通过，保留逆向位姿闭合、刚体共识及双向深度检查。支持一条水平或垂直分界线两侧的不同尺度，不能外推到任意局部畸变、运动物体或多个相机都存在尺度错误的情形。

When neither a single scale nor a split explains the observations, try smooth drift. Write observed depth as aligned depth times **G = c + a(u/(w−1) − ½) + b(v/(h−1) − ½)**. Fit G to exp(−ℓ) using Huber reweighting. An affine function takes its extrema at corners, so checking the four corners bounds every pixel's correction to [0.85, 1.15]. The four fits must agree at every corner and validate at least 70% of the held observations in each quadrant. With raw SIFT positions the sparse lower right of the horizontal gradient verified 15/23. A round trip of local Lucas–Kanade tracking brought this to 17/23. Unreliable updates retain the original ray. The browser divides by G once, then checks both projection directions.

连续漂移采用二维仿射深度增益，按光轴比的倒数做 Huber 重加权拟合。检查四角约束整个图像上的增益，四个象限分别核验。首轮横向渐变右下角仅通过 15/23。用双向局部光流细化坐标，失败时保留原匹配参与分母，得到 17/23。这个模型只在前两条路线均未给出候选时尝试，不能说明任意局部变形可恢复。

```sh
mkdir -p playtest/regions
python experiments/coast-registration.py playtest/regions > playtest/regions.jsonl
node experiments/register-room.mjs playtest/regions.jsonl playtest/regions
```

[Analytic room, OpenCV 5.1.0](../evidence/memory/regional-depth.json). On the original split case the old global correction accepted 0/3. The regional path accepted 3/3. At −0.48, +0.12 and +0.48 m, position errors were 5.16, 5.59 and 3.13 mm with 8, 12 and 10 mutually supported patches. Horizontal and off-centre splits also passed. Horizontal error fell from 7.74 to 2.85 mm. For horizontal, oblique and partially masked gradients, errors were 9.21, 2.25 and 4.46 mm. The supported patches numbered 10, 8 and 5. The masked frame has a missing 100 px strip and a 35% depth error in a 70 × 80 px area. Radial and checkerboard distortions and a stationary split camera all returned UNKNOWN. These are synthetic depths with known intrinsics. The previous global-drift 6/6 and model-estimated 1/6 have distinct inputs. No learned depth was rerun.

[解析房间复验](../evidence/memory/regional-depth.json)中，原左右反向漂移案例由 0/3 变为 3/3，最大位置误差 5.59 毫米。横向分区与偏心分区也通过。横向渐变、斜向渐变、遮挡加异常深度三例误差分别为 9.21、2.25、4.46 毫米，分别支持 10、8、5 个可编辑面片。径向畸变、棋盘式漂移和静止相机分区保留未知。此处给定内参并使用解析深度，不能替代统一尺度 6/6 和 MoGe 估计输入 1/6 的历史记录。

The [MoGe truncated alignment objective](https://github.com/microsoft/MoGe/blob/main/moge/utils/alignment.py), [TEASER++ scalar consensus](https://github.com/MIT-SPARK/TEASER-plusplus/blob/master/teaser/src/registration.cc) and [VGGT optical conventions](https://github.com/facebookresearch/vggt/blob/main/vggt/utils/geometry.py) informed this implementation. MoGe and TEASER++ code carry MIT licences with separate terms for model components. VGGT and its checkpoints carry separate conditions described in the [source review](frontier-research.md). The offline Python tool calls [OpenCV Lucas–Kanade](https://github.com/opencv/opencv/blob/5.x/modules/video/src/lkpyramid.cpp) via the existing optional [Apache 2.0 dependency](https://github.com/opencv/opencv/blob/5.x/LICENSE). This is an independent estimator. No external project code, weights or datasets are included.

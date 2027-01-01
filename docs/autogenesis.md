# Autogenesis · 使用指南

0.13.0 主程序使用独立的本地工程库，初次打开可读取 0.10.0 或更早的库。保留旧库及其恢复副本。潮门生成包与主程序同版，搭配 Jielliuq 0.10.0。历史世界和航线按各自的原始运行时打开。

## 创作

用 Node 24 运行 `npm ci`、`npm run build`。在仓库根目录执行 `python -m http.server 8000 --bind 127.0.0.1 --directory dist`，访问 http://127.0.0.1:8000/。打开「浏览」中的素材入口，选图、视频、文本、GLB 或 .depth.json，进入「空间关系」。检查对象证据、未知字段和约束，调整尺寸、位置或类别后生成。展开「候选布局」可比较三个几何方案，锁定对象不会移动。检查重叠原因，在可用方案中点选预览，撤销后可重新生成。可在对象编辑器导出语义图。生成后从操作菜单回到语义编辑器。

单图深度是相机空间估计。没有标定锚点时，世界比例保持 UNKNOWN。正光轴深度 z 对应右手相机空间 ((u−cx)z/fx, (cy−v)z/fy, −z)。零深度、零置信度和异常值代表缺失。处理深度边沿时暂停跨边求法线。切平面残差用于切割连通面片，编辑器将大面片投影成最多 12 个平台或岩体代理。代理的类别、尺度、支撑与遮挡都需要核对。倒伏、镜面和无纹理物体容易发生误合并。

### 本机研究工具

浏览器核心无需 Python。运行浏览器复核前用 `npx playwright install chromium` 安装浏览器。只在持有相应权利的本机研究环境使用模型工具。用独立 Python 3.12 环境和上游代码依赖，将 MoGe 仓库设为 PYTHONPATH。给出可信的本地检查点、输入图和新的输出文件路径。

```sh
python tools/moge-depth.py CHECKPOINT photo.jpg photo.depth.json
python tools/register-rgbd.py a.jpg a.depth.json b.jpg b.depth.json > pairs.json
node tools/depth-views.js a.depth.json b.depth.json pairs.json > room.json
node tools/depth-play.js dist room.json import-report.json
```

配准工具可独立使用 NumPy、Pillow 和 OpenCV。使用双向特征比值检验、深度边界筛除、刚性最小二乘与重投影深度复查。固定随机种子。两视图需要相容的相机模型和统一的名义尺度。只有得到 INFERRED 时才将最多 24 对局部地标交给 `locateView`。返回的矩阵是 Three.js 列主序，世界坐标系由参考帧定义。可用 `registerScene` 关联多视图检测，输入的检测中心、类别和尺度由调用者提供。同帧多对一、近似并列、类别冲突会生成问题记录。单帧代理编号不保证跨帧稳定。

`depthViews` 保留第一帧的设计坐标和面片身份。命令行可以在参考文件后连续给出最多七组深度和地标文件。程序核对深度包的字节摘要，重新计算刚性位姿，并双向检查像素投影。深度包携带原图摘要时，配准命令也会核对图像。摘要只确认输入对应关系。导入输出的 room.json，选择「空间关系」，可以查看匹配视角的数量和各个面的证据。补充视角不修改参考形状，也不会把画面外的物体补成可通行空间。只有方向或没有得到位姿时，仍可编辑参考帧。

## SDK

```js
import {brief,planWorld,createWorkshop,restoreWorkshop} from 'v2wpro'
const doc=brief('河流东岸园区内三座塔，连接道路',8131)
const plan=planWorld(doc,{budget:3})
if(plan.selected===null)throw Error('No verified candidate')
console.table(plan.candidates)
const writeIds=[doc.objects[0].id]
const editor=createWorkshop(doc,{writeIds})
const restored=restoreWorkshop(editor.export(),{writeIds})
console.log(restored.snapshot().revision)
```

候选使用联合约束求解、几何验证与评分。事件调用 `dispatch(event, revision)`，修订号从 0 起。每次写入在副本中运行，再验证工程。失败时不更新历史。调用方限定 writeIds，日志无权扩大范围。undo 与 redo 也消耗 32 条历史额度。flight 事件仅在已声明的范围内搜索修订。[示例](../test/autogenesis.test.js)展示成功与拒绝路径。

## 与游戏、运动引擎交换

`v2wpro/tidal` 固定地貌、三座运动平台、12 个潮门及共享姿态。右手系，+Y 向上，米，120 Hz。默认路线的主题键为 v2w013-snowmelt 或 v2w013-estuary。新增的 -o8、-o16、-o24 后缀影响中央列拱门的每侧偏移。主题键是数据，不接受脚本、网络地址或任意模块。

在游戏的潮门航线中按 K 导出最多 60 秒的采样。游戏可在本机利用独立 Worker 检查，也可用本机已核实的 Jielliuq three 入口手动检查。参数由操作者指定，不能从轨迹记录读入代码路径。

```sh
node tools/tidal-feedback.js JIELLIUQ_THREE_ENTRY flight.json
node tools/tidal-feedback.js JIELLIUQ_THREE_ENTRY flight.json --stress
```

第一条验证记录的相邻采样点之间的球体扫掠，第二条只对无碰撞记录人为加入横向偏差用于反例。游戏的 impacts 按时间递增。attempts 是最多 256 个接触前目标和包络的同序前缀。每项包括 tick、target 和 envelope，取值 hull（3.20 米）或 shield（3.26 米）。先在原版复查碰撞前的运动，再检查修正后的轨迹。任一事件缺失或无法复现，结果为 UNKNOWN，revision 为空。动态平台在两端变换至平台局部参考系。用接触点在原始三角形上定位所属表面。只在唯一命中中央拱肋时试更大的开口，保留相邻列。桥面、运动平台、表面交线或缺少接触点时不试改拱门。响应中的 revision 给出可分享主题与种子，null 表示没有候选通过。NO_CONTACT 仅适用于被检查的弦段。内部、未加载区域与记录之外的轨迹都属于未知范围。越出走廊、错版、错误出生点、异常位移会拒绝分析。诊断记录不能当作输入回放或实测安全认证。

## English quick start

Build with Node 24 using `npm ci` and `npm run build`. In the reference panel, select a local .depth.json file and choose Spatial relationships. Review inferred scale and category before generating. Expand Compare possible layouts to evaluate, preview and undo a verified candidate. The optional offline Python commands above require a trusted local environment. No model weights ship in the browser. Serve the built site with the loopback command above. Use the SDK example to compare verified candidates and restore a scoped editing session. On a Tidal flight press K to save a flight. Run the first feedback command against an installed Jielliuq Three entry. The returned revision names a seed and versioned route. Only recorded chords were examined. See [research notes and measured limits](frontier-research.md).

## 局部距离场

`spatialQuery(project).field` 接收编译工程中明确驻留的区块坐标。坐标按 X、Z 顺序给出，每轴每块 220 米。最多 81 块。调用方选择需要检查的完整范围和周围区块。探测球跨出已声明的覆盖时返回 UNKNOWN。RESIDENT 只表示在指定区块内查询已知三角形，不能保证没有其他区块的几何伸入，也不表示该点可通行。开放网格两侧的内外符号都未知。水面只用于画面。

```js
import {brief, compileSemantic, spatialQuery} from 'v2wpro'
const {project} = compileSemantic(brief('Tower', 8131))
const q = spatialQuery(project)
const epoch = q.occupy([{id:'platform', center:[110,50,110],
  velocity:[20,0,0], start:0, end:1, radius:2}])
const f = q.field([[0,0]], epoch, {cell:4, range:40, capacity:4096})
const estimated = f.sample([120,50,110], .5)
const direct = f.sample([120,50,110], .5, true)
console.log(estimated, direct, f.stats())
```

速度可选，单位为米每秒。中心位置对应 start，生效窗口左闭右开。每次查询独立计算运动球的距离。只有已知球内部才返回 inside-sphere。replace 和 occupy 均产生新版本，旧距离场拒绝查询。默认网格边长 4 米，范围 40 米，最多 4096 个采样。upper 为 null 表示没有有限上界。精查参数 true 使用同一截断半径逐三角形计算，仍只覆盖指定几何和时刻。预处理和冷查询放在编辑任务或工作线程，飞行期间由运动引擎执行最终连续碰撞检查。

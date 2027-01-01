# 空间认知 · 0.10.0-alpha.3 实验记录

记录时该分支仍在开发 Alpha.3，尚未发布 Alpha.3、Beta.1 或正式版。这个版本仍可读取 Alpha.2 工程。历史标签保持不变。复现请使用 [Alpha.3 源码](https://github.com/styayur/V2Wpro/tree/v0.10.0-alpha.3) 的临时工作副本，生成示例的命令会重写 examples/spatial 下的文件。证据目录为 evidence/spatial，原始运行目录由复测者指定。

## 复现

使用 Node 24.24、FFmpeg、Playwright Chromium。先运行 `npm ci` 和 `npx playwright install chromium`。FFMPEG 环境变量指向可执行文件。命令在仓库根目录运行，输出目录必须全新。对照组在 675247ae861ab7319582db4929cadd015a6b6ef1 独立工作树执行，跳过 --joint。git rev-parse HEAD 记录受试提交。

~~~powershell
node --test
node tools/build.js
node tools/fusion-benchmark.js playtest/spatial/benchmark.json all --joint
node tools/fusion-play.js dist playtest/spatial/ui
node tools/fusion-feedback.js dist playtest/spatial/feedback
node tools/spatial-edit.js dist playtest/spatial/edit.json
$env:D3D=1
$env:GEOGRAPHY=1
node tools/soak.js dist continuous 3600 playtest/spatial/hour.json
~~~

## 布局与回退

solve(doc,{joint:true}) 只返回提案。编辑器中预览后可撤销，验证并生成才会应用。保持历史工程默认编译行为。先执行硬约束投影和环见证，再按 priority × confidence 排序。尝试沿父子方向、反方向、均分位移和逆序投影。聚落树额外枚举矩形接触面与切向位置，回溯时禁止原来分离的建筑产生新平面穿插。单次投影最初只能修复 GLB 中的 8 条。接触搜索默认至多 8192 次尝试，四个方向各至多 16 轮，默认超时 2 秒。达到墙钟预算时抛错，不能返回半成品。scope 限制可移动端点。仅在原始离散代价严格降低后，才按尺寸归一的投影残差与总位移打破平局。未验证的观测仍计原权重，残差为 null。该启发式没有全局最优保证。几何检查失败的提案不得作为有效世界。邻接成绩属于设计包围盒，不代表装饰网格或真实建筑物接触。

旧基准的 28 条软边保留原权重。总罚分 1014 降至 310，18 条可判定关系全部满足。另有 10 条 bank 关系缺乏可判定的实测定义。全部 28 条中只能确认 18 条。图像布局首次优化会触及干道，必须保留失败并检查其他候选。

河床仅支持宽度局部更新。线性插值终止于相邻河曲，端点外渐消 150 米，主河横向保守覆盖整个流域，再加 190 米采样和结构余量，所有显式桥面均失效。保留原有 Worker 代际检查和批量交换。轴线、种子、整体气候仍全量回退。计时从浏览器点击开始，直至编辑器返回、队列清空后再经过一帧。Worker 各任务耗时之和与主线程重叠，请勿累加。最后一帧间隔不是 GPU 时间。

## Lab 双视图

仅显式运行实验。离线核心不依赖 Python、模型或 OpenCV。独立 Python 环境安装 opencv-python-headless==5.1.0.95 与 numpy==2.5.5 后运行以下命令。未下载模型。轮子及其第三方二进制文件不随产品分发。[OpenCV Python 包许可](https://pypi.org/project/opencv-python-headless/)列出 MIT 包装、Apache 2.0 内核与第三方声明。

~~~powershell
python lab/stereo.py examples/spatial/yellowstone.jpg playtest/spatial/stereo.json
~~~

相机使用相同假定焦距。SIFT 双向匹配、RANSAC 本质矩阵、四组位姿与正深度筛选、三角化、最小视差与双侧误差筛选。只适合左右排版的双视图。没有标定、绝对尺度或联合束调整，重投影误差仅对保留点统计。不能推断剪辑顺序与空间关系。

## 复查范围

旧基准 34 例保留一个无判定真值案例。其余从 31/33 到 33/33，旧文字保留集从 6/8 到 8/8。否定短语先局部屏蔽再生成，保留独立正向要求供冲突检查。双层支洞使用雪融地貌，城市地貌中的主洞偏移 651 米。该修正保留塔和道路，未实现任意城市下方开洞。

[新增保留集](../examples/spatial/holdout.json)在 d459e04 固定 27 例，与原集按输入摘要去重并人工检查场景。图像按有把握的类别存在性标注，未给不可从照片推出的整体工程接受真值。旧开发集还包括真实剪辑视频，新增视觉集未另取视频。新文字判定 10/10，多模态判定 3/3，但多模态字段仅 4/5。photo-18 的图像与文字合计产生了额外一条 west。14 个视觉案例中标注类别精确率 6/7、召回率 6/20，Kansas 正射图没有足够轮廓。不是实例级定位成绩。样本很少，没有置信度校准。独立评价读取规划和几何包，检查锚点、方向、层高、洞廊数量、连接段及拒绝原因。未知仍为 null，0/0 表示缺乏真值。不会把生成成功直接计作识别正确。

双视图实验在 Windows 上使用 Python 3.15，OpenCV 5.1.0 和 NumPy 2.5.5。两个视图均注册，1290 对双向匹配，1273 对内点，1272 个正深度点，双侧 RMS 0.203 px，视差角中位数 1.32°。视差峡谷用两个侧翼各三个分区的中位点决定岩体的位置与尺寸。双桥台城从 Bend 影像取河曲，人工指定双桥和两岸高差。两者均保留干道冲突和复验。飞行录像仅覆盖选定高空视角。

~~~
node tools/cognition.js playtest/spatial/cognition.json
node tools/spatial-worlds.js
node tools/spatial-tour.js dist playtest/spatial/tours
node tools/spatial-section.js examples/fusion/basin/project.json playtest/spatial/section.json
~~~

## 距离查询

src/spatial-query.js 的 spatialQuery(project) 使用完整工程快照。probe([x,y,z],t,epoch) 返回局部三角距离、有限差分法向和截断状态。开放网格符号为 unknown，最远 40 米。occupy 接收最多 32 个半开时间窗的球形占用并替换整组，gallery(id,t,epoch) 以实测洞廊中线复查静态三角形和解析球，replace 在新工程验证通过后更新，旧版本查询报错。未验证自由路径规划及连续动态避障。汇流盆地上层端墙二维切片 51 × 31，间距 2 米，Float32 数组 6324 字节。1500 个中点双线性插值对同一截断距离的平均误差 0.061 米，最大 1.005 米。100 个探针共 21.2 毫秒。碰撞判断仍用网格。详见 [切片数据](../evidence/spatial/section.json)。

## 三仓隔离实验

在 Skimmer-Scraper 的独立临时 detached worktree 中安装其锁定依赖。该命令会写入临时宿主，拒绝普通分支及非指定提交。使用目标工程的原始 LF 字节。保留原 AGPL 依赖边界，发行包不含游戏或 Jielliuq 二进制。两条 10 公里轨迹均在浏览器真实时钟下采集，使用限定飞行桥接路线，地表贴面并未覆盖所有生成地貌。

~~~powershell
git -C ../Skimmer-Scraper worktree add --detach ../rigid-host d570d292abc00c86909fa1c418d4f0b598fd2482
npm ci --prefix ../rigid-host
$env:FUSION_PROJECT='examples/spatial/quays/project.json'
node tools/fusion-host.js ../rigid-host $env:FUSION_PROJECT ../rigid-build --rigid
$env:RECORD=1
node tools/stream-contact.js ../rigid-build estuary 8131 playtest/spatial/contact 10000
node tools/stream-pilot.js ../rigid-build v2w091-estuary 8131 playtest/spatial/flight 10000
~~~

[贴面](../evidence/spatial/rigid-contact.json) 10003.55 米，153.29 秒含离场，401 块生成、365 块退休。[多方向飞行](../evidence/spatial/rigid-flight.json) 10003.88 米，109.79 秒，437 块生成、401 块退休。两次无碰撞、等待或覆盖缺失。实际 0.7.0 运行于带改动的隔离游戏构建。Skimmer #142 原始分支仍用 0.6.0 做流式运动，独立审核和正式生产准入尚未完成。

记录时，生产消费端、完整安全与故障注入及八小时 Beta 候选长测仍待验证。开发和 Alpha 长测不能作为 Beta 证据。

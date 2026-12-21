# 空间认知施工记录

当前阶段为 Alpha.3 研发。Alpha.3、Beta.1 和 Stable 均未从此分支发行。此处用 0.10.0-alpha.2 的工程协议做兼容测试，未改写任何历史标签。证据目录为 evidence/spatial，原始运行目录由复测者指定。

## 复现

使用 Node 24.24、FFmpeg、Playwright Chromium。先运行 npm ci。FFMPEG 环境变量指向可执行文件。命令在仓库根目录运行，输出目录必须全新。对照组在 675247ae861ab7319582db4929cadd015a6b6ef1 独立工作树执行，跳过 --joint。git rev-parse HEAD 记录受试提交。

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

河床仅支持宽度局部更新。线性插值终止于相邻河曲，端点外渐消 150 米，主河横向保守覆盖整个流域，再加 190 米采样和结构余量，所有显式桥面均失效。保留原有 Worker 代际检查和批量交换。轴线、种子、整体气候仍全量回退。计时从浏览器点击开始，直至编辑器返回、队列清空后再经过一帧。Worker 各任务耗时之和与主线程重叠，不得累加；最后一帧间隔不是 GPU 时间。

## Lab 双视图

仅显式运行实验。离线核心不依赖 Python、模型或 OpenCV。独立 Python 环境安装 opencv-python-headless==5.1.0.95 与 numpy==2.5.5 后运行以下命令。未下载模型。轮子及其第三方二进制文件不随产品分发。[OpenCV Python 包许可](https://pypi.org/project/opencv-python-headless/)列出 MIT 包装、Apache 2.0 内核与第三方声明。

~~~powershell
python lab/stereo.py examples/spatial/yellowstone.jpg playtest/spatial/stereo.json
~~~

相机使用相同假定焦距。SIFT 双向匹配、RANSAC 本质矩阵、四组位姿与正深度筛选、三角化、最小视差与双侧误差筛选。只适合左右排版的双视图。没有标定、绝对尺度或联合束调整，重投影误差仅对保留点统计。不能推断剪辑顺序与空间关系。

## 待验证

视觉与多模态独立保留集、生产消费端、跨平台检查、距离场、原创世界验收、完整安全与故障注入、打包及公开预览和回下载均需单独证据。Beta 需等待 Alpha 发行并验证新内核消费端。最终候选连续八小时测试不可由开发对照长测替代。

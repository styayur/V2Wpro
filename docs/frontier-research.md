# 空间感知与局部编译实验

本页记录开发实验。模型权重、第三方数据、输入图像及模型生成的几何不会随包分发。只保存自建解析场景的数值统计和应用验证结果。来源许可与证据范围分开记录，训练数据逐项授权和输出再发行权尚未全部查清。

## 感知路线

|路线及来源|代码与权重|数据、输出及采用边界|
|---|---|---|
|[MoGe](https://github.com/microsoft/MoGe) · 7ff472d|主体 MIT，DINOv2 部分为 Apache 2.0。[MoGe-2 ViT-S](https://huggingface.co/microsoft/moge-2-vits-normal) 权重 CC BY-NC-SA 4.0，版本 3e105a1|本地非商业研究。训练数据条款未逐项验证。未获得推断几何的通用再分发许可。可选深度文件桥接，发行包不含模型。|
|[VGGT](https://github.com/facebookresearch/vggt/blob/main/LICENSE.txt) · a288dd0|VGGT 自定许可含军事用途限制。[原版 VGGT-1B](https://huggingface.co/facebook/VGGT-1B) 权重 CC BY-NC 4.0。商用检查点是单独的下载。|训练集、模型输出及商用权分别待核。仅评估受控解析视角。5,026,367,224 字节的文件已超过离线轻量核心的部署预算。|
|[SAM 3D Objects](https://github.com/facebookresearch/sam-3d-objects/blob/main/doc/setup.md)|[模型卡](https://huggingface.co/facebook/sam-3d-objects)及[SAM 许可](https://github.com/facebookresearch/sam-3d-objects/blob/main/LICENSE)覆盖软件、模型和权重，含再分发条件及贸易限制。需获准访问。|本机无符合要求的 NVIDIA 32 GB 显存设备。数据、输出权利与实际推断均 NOT_VERIFIED，不捆绑。|
|[ConceptGraphs](https://github.com/concept-graphs/concept-graphs) · 93277a0|MIT。依赖的分割、描述与语言模型各有条款。|只运行源码的批量关联规则，手工给出相似度。未导入第三方训练集、权重、对象库。完整识别与输出再利用 NOT_VERIFIED。|
|[OpenScene](https://github.com/pengsongyou/openscene) · 0f369bc|Apache 2.0。OpenSeg、CLIP 和各数据集的条件独立。|只运行 NumPy 点图映射。无预训练语义特征或数据集。整套识别与语义输出授权 NOT_VERIFIED。|

[MoGe-2 的模型卡](https://huggingface.co/microsoft/moge-2-vits-normal)列出 Waymo Open Dataset、Argoverse 2、ARKitScenes、Taskonomy、Structured3D、3D Ken Burns、Mid-Air、SYNTHIA、ScanNet++ 和 Synscapes。Waymo LLC 的[非商业数据许可](https://waymo.com/open/terms/)对使用和模型传播另有约束。逐项核查见下文。部分许可和具体使用权仍待确认。未取用训练集或分发模型。

`experiments/metric-room.py` 生成带遮挡、地面和三个盒体的解析 RGB-D。已知真值中位深度构造的常量基线 AbsRel 0.2373。MoGe 自估视角 0.0734，提供视角 0.0536。这是单个解析房间的尺度实验。旧照片任务精确率 6/7、召回率 6/20 没有得到可证实的提升。[数值](../evidence/frontier/depth-room.json)与[浏览器导入](../evidence/frontier/depth-import.json)分开记录。

`experiments/register-room.py` 输出六组刚性对应，`experiments/register-room.mjs` 用 SDK 对照真值。加检查点参数后改用模型估计深度。解析输入 5/6 获得位姿，最大平移误差 8.49 毫米。估计输入仅 1/6。双向遮挡核对与严格共识会牺牲召回。保留拒绝结果，避免跨视角错误融合。[解析输入](../evidence/frontier/registration.json) · [估计输入](../evidence/frontier/registration-estimated.json)

`experiments/vggt-room.py` 检查权重 SHA-256 后在 CPU 上运行原版 [VGGT-1B 860abec](https://huggingface.co/facebook/VGGT-1B/tree/860abec7937da0a4c03c41d3c269c366e82abdf9)。每组两张 336 × 224 的图像，不提供内参。两组 ±0.48 米横移的旋转误差为 0.49°、0.47°，平移方向误差为 4.23°、4.68°。两帧共用真值中位深度对齐后，深度 AbsRel 为 0.0169、0.0252，估计位移仍仅 0.311、0.345 米。静止对照仍有 0.0012 米伪位移。文件映射花费 37.6 秒，首次前向含机械盘缺页和其他任务的 I/O 竞争，耗时 1375.8 秒。其余两次为 18.3、20.8 秒。此结果与单图、已知视角及其他分辨率的实验不可直接排名。未进入浏览器依赖或实时路径。[位姿与对齐统计](../evidence/frontier/vggt.json)

补充实验 `experiments/bearing.py` 只用图像与内参。通过双目本质矩阵得到方向，还需正深度、充分视差和非平面支持。六次移动有两次得到方向，平移方向误差 0.60°、0.27°，旋转误差 0.12°、0.20°。平面、静止、纯旋转与无纹理均拒绝。精确平面曾触发 OpenCV 多项式求解失败，现保留未知状态。方向不能生成世界地标。[方向对照](../evidence/frontier/bearing.json)

`experiments/patch-room.py DIR` 生成参考帧、左右两个视角与纹理不匹配的反例。按[指南](autogenesis.md)运行三次配准，用 `tools/depth-views.js` 依次合并 right、left、weak 到 DIR/room.json。运行 `node experiments/patch-eval.mjs DIR`，最后才读取真实相机位置和解析面参数。相机空间误差门限为深度的 3%，两个方向都要求严格超过面片总像素的 60% 且至少 12 个支持点。没有观测的像素计入分母。

原始分割把垂直面与缺失法向混淆，导致[18 个关联中 6 个无法判定](../evidence/frontier/patch-quality-before.json)。初步分离法向后保留 14 个。交线过渡像素仍会产生假条带，改从有三个方向近似一致邻点的内部像素开始生长。使用真实面占比超过 90% 作为独立评估的可分类标准，两组分别保留 10、8 条，均在同一解析面，反例没有合并。[面级对照](../evidence/frontier/patch-quality.json) · [浏览器重新生成](../evidence/frontier/patch-browser.json)。同一张 MoGe 照片的[可编辑估计表面](../evidence/frontier/patch-meanders.json)由 12 变为 4，保留 174,592 个有效深度样本。面片数量不衡量真实物体识别率。

`experiments/openscene.py`、`experiments/concepts.py` 接受对应的本地源码目录，先核对源文件 SHA-256，再单独加载被测函数。双视角横移 ±0.48 米时，投影深度相差超过 10 厘米的样本在默认 25% 阈值下分别为 827、841，调至 3% 后为 0、5。[投影实验](../evidence/frontier/openscene.json)。同帧等分检测会同时落入同一身份，因而本系统遇到多对一时保留歧义。[关联实验](../evidence/frontier/concepts.json)

### 图像级类别对照

[OpenAI CLIP](https://github.com/openai/CLIP/blob/main/LICENSE) 的代码采用 MIT，所用的 [Xenova ONNX 转换版本](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523) 标注 MIT。[上游模型卡](https://github.com/openai/CLIP/blob/main/model-card.md)将部署排除在预期用途之外。训练素材为公开网络图文对，未取得训练集或通用输出再许可证明。只做本机研究。

`python experiments/clip-cards.py DIRECTORY evidence/spatial/cognition.json` 检查目录内的 tokenizer.json、preprocessor_config.json 和两个量化编码器的 SHA-256，再用 CPU 执行。依赖 Pillow、NumPy、tokenizers 和 onnxruntime。共 155,846,147 字节。整图居中裁剪，三种前缀的正负提示词分别归一化并取均值，按两个余弦相似度之差判定。提示词与 0、0.01 两个判定点在对照前固定。两次运行 41 个标注对的分差完全一致。第二次加载 1.66 秒，编码文字 0.17 秒，17 张图解码与视觉推断合计 1.94 秒。

[分组结果](../evidence/frontier/clip-cards.json)中原有 14 张照片的精确率与召回率为 6/7、6/20。零阈值时降至 5/8、5/20，提高至 0.01 时为 2/4、2/20。另三张多模态样本在只看图片时从 1/2、1/2 变为 2/5、2/2。样本过少，且已有历史对照，不能用来声明泛化能力。整图存在性不能放置三维对象，不接入默认识别。

## 编译与世界

[Infinigen](https://github.com/princeton-vl/infinigen) 的组合规则和 [Voxel Tools](https://github.com/Zylann/godot_voxel) 的分块思想适用于局部算子。[Salsa](https://salsa-rs.github.io/salsa/overview.html) 的依赖跟踪启发了显式依赖键。[OpenUSD](https://openusd.org/release/intro.html) 与 [3D Tiles](https://github.com/CesiumGS/3d-tiles) 分别提供组合、分层和流送的参考。保持已有语义、区块与几何交换格式，没有新增这些运行时或声称格式兼容。

验证器每实例最多 96 个包和 32 MiB 键及缓冲区预算，JS 对象开销额外计算。区域足迹、全球道路水系、所在块细节等串行化为私有键。保持三角形与扫掠精度。没有依赖的高度或朝向变化允许复用邻块网格。遇到变化仍运行全部查询。反复宽度修改和未出现过的高度修改都与冷启动结果逐项比较。[Node 对照](../evidence/frontier/verify-cost.json)

真实 Chromium 以旧、新、新、旧顺序启动，每次对同一场景编辑 12 次，每次与强制全重建指纹核对。24 对样本的编辑中位值 360.55 → 179.00 ms，p95 395.10 → 353.60 ms。验证中位值 223 → 47.35 ms，回收后 JS 堆中位值 8,619,322 → 8,755,266 字节。并发负载下的开发机短测，未涵盖任意世界或长时寿命。[汇总](../evidence/frontier/editor.json)由 `node tools/editor-summary.js` 生成。原始观测位于同目录的 editor-*.json。

使用游戏实际导出的[融雪](../evidence/frontier/snowmelt.json)和[河口](../evidence/frontier/estuary.json)轨迹进行再编译与逐弦扫掠。[偏航反例](../evidence/frontier/deviation.json)明确标记了人为位移。修订适用范围见[指南](autogenesis.md)。[中心线扫描](../evidence/frontier/corridors.json)在两种地貌、五个种子和 66、132 米每秒下运行，共检查 70,160 条弦。所有案例的默认开口均无接触。这一检查使用解析中心线，不代表驾驶成功率。

更长的无操舵对照发现护盾已修改轨迹终点，原先仅检查修正后的位置会漏掉接触。保留旧反例。游戏版本 [e94e6cb](https://github.com/styayur/Skimmer-Scraper/commit/e94e6cb1fc9f632b52432b902aaa49887c8e5420) 同时记录目标与修正位置。用 3.26 米护盾包络在第 [1847](../evidence/frontier/snowmelt-contact.json) 和 [1232](../evidence/frontier/estuary-contact.json) 步复现桥面接触。四种拱门开口都无法解决。现在只对唯一命中拱肋的记录试改，两个反例各由四次降为一次验证。[偏航反例再测](../evidence/frontier/arch-witness.json)仍在第 168、191 步命中两根不同拱肋，单侧多 16 米后通过该段扫掠。

[布局编辑器](../evidence/frontier/layouts2.png)的[浏览器记录](../evidence/frontier/layouts2.json)涵盖停止、预览、撤销与生成。每轮上限三种方案，相同布局去重，干道重叠的方案保留原因并禁止选择。

## 驻留区块的距离界

`node --expose-gc experiments/resident-field.mjs` 对照九块融雪地形中 43,036 个三角形。方法利用到固定表面距离的 1-Lipschitz 性质。以中心值 d 和离中心的距离 r 构造下界 max(0,d−r) 和上界 d+r。中心采样已截断时放弃后者。精查按每块的实际包围盒筛选，纳入跨越区块归属边界的几何。给定的运动球按查询时刻单独合并。活动球或工程变化会使快照失效。

首次断言把整条路径当作已覆盖。末段 120 个点的 40 米探测球伸出第三排区块，实际返回 UNKNOWN。保留原坐标，用独立矩形覆盖条件核对。两组共 8,192 个点，余下 8,072 个精查值都在预测区间内。对其中 127 点额外扫描全部三角形，截断精查值一致。检查范围限于提供的三角形，不推断未知实体的内部。

[带速度输入的复测](../evidence/frontier/resident-field.json)使用相同静态场景。准备耗时 330.7 ms，GC 后 ArrayBuffer 增量约 3.08 MiB，尚未填充采样表。连续路径重复查询每点中位数从精查 23.88 降到 4.62 微秒，离散采样从 48.34 降到 5.33 微秒。区间宽度 p95 分别为 5.35 和 5.44 米。离散冷查每点 44.25 微秒，首轮只有 119 个缓存命中。[先前一轮](../evidence/frontier/resident-field-before.json)离散冷查为 68.55 微秒，高于当轮精查的 45.59 微秒。机器存在并发负载，未证明首次查询有收益。只供选址和粗筛，连续扫掠仍由 Jielliuq 执行。

## 数据来源与输出边界

2026-12-28 核查。下列条件用于决定本项目的打包范围。公开模型卡、论文与数据入口不能证明某一批次的授权链。没有下载训练集、接受额外协议或代用户承诺用途。模型工具在可信的本地环境单独运行。SDK 不含这些权重、数据、推断结果、训练集转换器或自动下载器。

### MoGe-2 ViT-S

[模型卡](https://huggingface.co/microsoft/moge-2-vits-normal)使用开放式列举。以下覆盖点名的十项。条件相同的项目各自链接原文。

|来源|已查明的范围|
|---|---|
|[Waymo Open Dataset](https://waymo.com/open/terms/)|适用 Waymo LLC 非商业数据协议，模型卡另指明本模型使用该数据。未验证模型或衍生物的再分发资格。|
|[Argoverse 2](https://github.com/argoverse/av2-api/blob/main/NOTICE) · [3D Ken Burns](https://github.com/sniklaus/3d-ken-burns/blob/master/README.md) · [Mid-Air](https://midair.ulg.ac.be/index.html)|各自列出 CC BY-NC-SA 4.0，需注意署名、非商业和相同方式共享条件。|
|[ARKitScenes](https://github.com/apple-aiml-research/ARKitScenes/blob/main/LICENSE)|Apple 文本以软件为标的，含非商业条款和依赖历史月活门槛的另一组条件。未核实对原始数据、模型、输出及具体主体的适用性。|
|[Taskonomy](https://github.com/StanfordVL/taskonomy/blob/master/data/LICENSE)|研究与教学用途有约束。新用户须通过正式渠道取得，禁止私下再发布。|
|[Structured3D](https://drive.google.com/file/d/13ZwWpU_557ZQccwOUJ8H5lvXD7MeZFMa/view)|须获准访问，限非商业研究与教学，要求引用，不得分发全部或部分数据。|
|[SYNTHIA](https://www.cv-foundation.org/openaccess/content_cvpr_2016/html/Ros_The_SYNTHIA_Dataset_CVPR_2016_paper.html)|已确认论文及数据来源。官方数据入口未能返回可核实的适用许可，NOT_VERIFIED。|
|[ScanNet++](https://scannetpp.mlsg.cit.tum.de/scannetpp/static/scannetpp-terms-of-use.pdf)|须获准访问，非商业研究与教学，接收者也须签署，另有个人数据处理责任。|
|[Synscapes](https://synscapes.on.liu.se/download.html)|非商业，明确限制原数据及其改编传播，允许在不复现数据的条件下交流研究。|

### VGGT-1B

[原论文训练数据段](https://arxiv.org/html/2503.11651v1)给出以下线索。权重按[实际检查点](https://huggingface.co/facebook/VGGT-1B)核查。未使用另行提供的商业版本。没有把此表解释为研究人员拥有公开发布模型、原始素材或输出的权利。

|来源|已查明的范围|
|---|---|
|[CO3Dv2](https://github.com/facebookresearch/co3d/blob/main/README.md) · [DL3DV](https://github.com/DL3DV-10K/Dataset/blob/main/License.md)|CC BY-NC 4.0。DL3DV 另有数据集条款。|
|[BlendedMVS](https://github.com/YoYo000/BlendedMVS) · [MegaDepth](https://research.cs.cornell.edu/megadepth/)|当前页面列出 CC BY 4.0。MegaDepth 的深度、重建和原照片分开，照片权利各异。|
|[Kubric](https://github.com/google-research/kubric/blob/main/docs/source/X_assets.rst) · [Habitat](https://github.com/facebookresearch/habitat-sim)|工具与各自加载的场景、素材分开。训练使用的资产清单未确认。|
|[WildRGB-D](https://github.com/wildrgbd/wildrgbd) · [PointOdyssey](https://github.com/y-zheng18/point_odyssey/blob/main/README.md)|项目仓库和下载说明不足以确认全部原始资产权利。|
|[ScanNet](https://github.com/ScanNet/ScanNet) · [Replica](https://github.com/facebookresearch/Replica-Dataset/blob/main/LICENSE)|前者要求提交数据使用协议，后者有非商业或非营利研究等用途限制。|
|[Hypersim](https://github.com/apple-aiml-research/ml-hypersim) · [Virtual KITTI](https://europe.naverlabs.com/research/computer-vision/proxy-virtual-worlds-vkitti-1/)|前者列 CC BY-SA 3.0，后者原版列 CC BY-NC-SA 3.0。实际训练版本未独立核实。|
|[Mapillary](https://help.mapillary.com/hc/en-us/articles/115001770409-CC-BY-SA-license-for-open-data) · [MVS-Synth](https://huggingface.co/datasets/phuang17/MVS-Synth/blob/main/README.md)|开放街景与特定打包集合的许可范围需区分。MVS-Synth 涉及第三方游戏画面，复用权未确认。|
|[Aria Synthetic Environments 与 Aria Digital Twin](https://github.com/facebookresearch/projectaria_tools/blob/main/README.md)|工具许可单列。两个数据集各自使用条件仍未得到验证。|
|艺术家制作的合成资产|论文只给出相似来源，文件清单与各自权利信息未知。|

未得到明确授权的环节保留 NOT_VERIFIED。保留独立编写的适配代码，以及研究数据上误差、耗时和失败计数。一项数据源的条款不能直接决定每个新场景推断输出的权利。外部输入、模型的具体合同与拟进行的输出使用仍需分别核实。

## 跨帧尺度反例

在已知视角、相同解析房间上补做八组横移，共十四组。用两边已配对的深度点估计带相对尺度的三维变换，倍率限制在 0.85 到 1.15 之间。保持 5 厘米残差门槛、双向 3% 深度检查和过半内点要求。固定尺度通过 3/14，拟合尺度通过 5/14。配准中位耗时分别为 201、207 毫秒，不含模型推断。纹理组真实位移 0.12 米时，拟合倍率为 1.108，位移误差 0.128 米。内点增多没有保证相机位置可信。保留固定尺度，命令行与浏览器均不启用此修正。

在已准备模型的研究环境以 `python experiments/register-room.py CHECKPOINT --study-scale > pairs.jsonl` 生成两组对照，运行 `node experiments/register-room.mjs pairs.jsonl` 计算[误差](../evidence/frontier/registration-scale.json)。额外视角仍来自同一间房，不是对未知地点的泛化验证。

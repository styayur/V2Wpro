# V2Wpro 0.13.0 · Autogenesis

[Guide and SDK / 使用指南](autogenesis.md) · [Experiments / 研究记录](frontier-research.md) · [Published builds / 已发行版本](https://github.com/styayur/V2Wpro/releases)

Create a layout from a local depth packet or from the existing text, photo, video and GLB inputs. Compare geometry, inspect conflicting constraints, edit a candidate and undo it. A local depth packet is an inference. Scale, object category and unsupported space remain uncertain. No pretrained model ships with this build.

The optional v2w-stream/tidal and v2w-stream/study entry points share seeded flight geometry with Skimmer. For the 0.13.0 route, use Jielliuq 0.10.0. Flight studies check the recorded path, including contact attempts. Only an unambiguous arch contact can suggest a wider route. Variants keep the seed. The previous static GLB route remains available.

The new shelf first looks for the 0.10 library, then the older stable shelf. Saves use a separate key. Back up local files before switching site or browser profiles. Earlier releases cannot open new generator identities. The previous [0.10 package](https://github.com/styayur/V2Wpro/releases/tag/v0.10.0) remains available.

从本地材料或深度文件开始，在空间关系面板比较布局、查看冲突、调整和撤销。图像几何、尺度与类别是待核实的推断。浏览器包不带模型权重。潮门支持与 0.10.0 运动包联动，记录只用于检查已飞航段。旧版静态 GLB 流程仍可使用。

新世界库在第一次使用时查找旧正式版的库，保存时使用独立的键。切换站点或浏览器配置前请导出工程。旧版无法识别新的生成器身份。

## Rebuilding the published root

The shipping root includes the source and licensing disclosure. Use a clean LF checkout with Node 24, npm ci and npm run build. Before running `node tools/stamp-site.js`, apply the [pinned Pages action](https://github.com/styayur/portfolio-governance/tree/7ee9c3edb9829c1c8d81e135580f819583f7d179/actions/pages) to `dist`. It changes the entry point and creates `source-info.html` and `source-info.json`. Set `REQUIRE_SITE_SOURCE=true` when stamping the release. The verifier checks the revision, source links and entry digest. Package and run endurance on that same tree. Pinned previews and historical rollback roots keep their original bytes.

正式站点先给首页添加源码及许可入口，再生成清单。离线包与长测使用同一份已核对的站点文件。历史预览和回滚站点保留原件。

# V2Wpro v0.10.0 — Convergence / 收敛

[Launch · 打开 0.10.0 存档](https://styayur.github.io/V2Wpro/preview/convergence-stable/) · [SDK](https://github.com/styayur/V2Wpro/blob/v0.10.0/docs/sdk.md)

## English

Version 0.10.0 opens the 0.9.1 library on first use and saves changes to a new key. Export JSON before switching versions. Import RC or Beta files explicitly. The four previews remain available. Browser fullscreen is optional and starts only from the tools menu. The layers, tools and information icons remain usable without it.

- Reopen older projects, detect stale library writes and reject invalid Worker replies. Recover after a lost context or failed terrain load. Use the Inspector to retry.
- Export a 660 m static flight region from Estuary or Snowmelt and import it in Skimmer 0.18.0. Check the downloaded diagnostic against the original GLB, revise the project and fly again. Local GLB flights use Skimmer's built-in engine. Jielliuq 0.7.0 can replay the same triangles separately. Existing v2w091 links keep their original generator.
- Review inferred, specified and unknown evidence. Visual matching, automated corrections and multi-view research remain experimental. No arbitrary JSON loading in Skimmer, general reconstruction or all-terrain safety guarantee.
- The eight-hour run belongs to Beta.1. This release uses short tests. Physical mobile devices remain NOT_VERIFIED.

Extract the offline archive and open Open.html. The source requires Node 24 and FFmpeg for the full suite. Run npm ci, npm test and npm run build. Check SHA256SUMS.txt before use. The manifest records the commit, site identity, versions and evidence scope.

## 中文

正式版首次读取 0.9.1 世界库，保存时写入新位置。切换前请先导出工程。从 RC 或 Beta 迁入时请手动导入 JSON。四个预览地址保持独立。移动视口自动铺满，只有主动选择工具菜单中的全屏才会请求浏览器权限。

- 支持历史工程、标签页写入冲突检测和异常 Worker 响应拒绝。地形中断后可从检查器重试，支持 WebGL 上下文恢复。
- 河口与融雪地貌可导出边长 660 米的静态飞行区。在 Skimmer 0.18.0 本地世界中飞行，导回诊断核对 GLB，调整工程后复飞。Skimmer 使用本地引擎，Jielliuq 0.7.0 可独立重放相同几何。原 v2w091 路线保留现有生成器。
- 区分指定、推测和未知。视觉识别、自动修订和多视图研究均为实验能力。暂不支持任意工程直载、通用重建或任意曲面安全保证。
- 八小时浸泡仅继承 Beta.1 历史记录。本版采用短时回归。实体移动设备为 NOT_VERIFIED。

离线包完整解压后打开 Open.html。源码完整测试使用 Node 24 和 FFmpeg，依次执行 npm ci、npm test、npm run build。使用前核对 SHA256SUMS.txt。发行清单记录提交、站点身份、版本与验收范围。

## Downloads · 下载与复核

Use the source ZIP for development, the offline ZIP for local use, and the worlds and contracts ZIP for reference inputs. The stream tarball includes the generator and flight provider. See the evidence ZIP for browser recordings, the compatibility review and measurements. Compare the release manifest with build-manifest.json in the 0.10.0 archive.

源码包用于开发，离线包可在本机运行，世界与契约包提供参考输入。流式生成器及跨越接口另见 tgz。证据包收录浏览器实录、兼容性复核与测量。可对照发行清单核验 0.10.0 存档站点的 build-manifest.json。

[0.9.1 recovery files · 恢复文件](https://github.com/styayur/V2Wpro/releases/tag/v0.9.1) · [Operations · 部署与回滚](https://github.com/styayur/V2Wpro/blob/v0.10.0/docs/deployment.md)

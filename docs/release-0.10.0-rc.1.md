# V2Wpro v0.10.0-rc.1 — Convergence / 收敛

[Preview · 独立预览](https://styayur.github.io/V2Wpro/preview/convergence-rc/) · [SDK](https://github.com/styayur/V2Wpro/blob/v0.10.0-rc.1/docs/sdk.md)

## English

At release, this candidate kept the 0.9.1 production entry and the three earlier preview URLs. Export an editable project before changing sites. The first save copies the earlier preview library to a separate key. Browser fullscreen is optional and starts only from the tools menu. The layers, tools and information icons remain usable without it.

- Reopen older projects, detect stale library writes and reject invalid Worker replies. Recover after a lost context or failed terrain load. Use the Inspector to retry.
- Import and export a 660 m static flight region for Estuary and Snowmelt in Skimmer 0.18.0. Check the downloaded diagnostic against the original GLB, revise the project and fly again. Local GLB flights use Skimmer's built-in engine. Jielliuq 0.7.0 can replay the same triangles separately. Existing v2w091 links keep their original generator.
- Review inferred, specified and unknown evidence. Visual matching, automated corrections and multi-view research remain experimental. No arbitrary JSON loading in Skimmer, general reconstruction or all-terrain safety guarantee.
- The eight-hour run belongs to Beta.1. This candidate uses short tests. Physical mobile devices remain NOT_VERIFIED.

Extract the offline archive and open Open.html. The source requires Node 24 and FFmpeg for the full suite. Run npm ci, npm test and npm run build. Check SHA256SUMS.txt before use. The manifest records the commit, site identity, versions and evidence scope.

## 中文

本候选版发布时使用独立预览，保留 0.9.1 生产入口和既有三处预览。切换站点前先导出工程，首次保存时写入独立世界库。移动视口自动铺满，只有主动选择工具菜单中的全屏才会请求浏览器权限。

- 支持历史工程、标签页写入冲突检测和异常 Worker 响应拒绝。地形中断后可从检查器重试，支持 WebGL 上下文恢复。
- 河口与融雪地貌可导出边长 660 米的静态飞行区。在 Skimmer 0.18.0 本地世界中飞行，导回诊断核对 GLB，调整工程后复飞。Skimmer 使用本地引擎，Jielliuq 0.7.0 可独立重放相同几何。原 v2w091 路线保留现有生成器。
- 区分指定、推测和未知。视觉识别、自动修订和多视图研究均为实验能力。暂不支持任意工程直载、通用重建或任意曲面安全保证。
- 八小时浸泡仅继承 Beta.1 历史记录。本版采用短时回归。实体移动设备为 NOT_VERIFIED。

离线包完整解压后打开 Open.html。源码完整测试使用 Node 24 和 FFmpeg，依次执行 npm ci、npm test、npm run build。使用前核对 SHA256SUMS.txt。发行清单记录提交、站点身份、版本与验收范围。

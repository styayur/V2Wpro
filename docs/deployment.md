# Pages deployment and recovery · 部署与恢复

Only dispatch **Verify and deploy** on main with the full reviewed main commit in expected_sha. Leave rollback_091 off for normal deployment. Push and pull request builds cannot publish. The job runs verification, checks each site file and constructs a fresh upload directory with the four pinned release previews. The GitHub Pages environment records the deployment.

在 main 手动触发 Verify and deploy。expected_sha 填入经审查的 main 完整提交，正常部署保持 rollback_091 关闭。工作流完成三平台验证后方可发布。生产根目录和四个历史预览逐文件核对，归档中的脚本不会被执行。

1. Before deployment, verify the RC preview, download the previous stable release and rehearse both modes with a clean destination. Run node tools/stamp-site.js after the production build. Use python tools/preview.py pages-candidate and python tools/preview.py pages-recovery --rollback-091.
2. Compare the live build-manifest.json commit and SHA-256 with release-manifest.json. Fetch every listed file. Check the bare URLs and the ?v=0.10.0 requests for the app, style sheet and worker, all four preview manifests, browser console, library, export, editing, touch and a flight.
3. For severe regression, dispatch the same reviewed main revision with rollback_091 enabled. This restores the original 0.9.1 manifest and files while preserving the previews. Recheck the five sites. Do not move published tags. Publish a corrected version through a new PR and release.

1. 部署前核验 RC 预览与上一稳定版。构建后执行 node tools/stamp-site.js，用上面两条 Python 命令在不同空目录中分别演练晋升和回滚。
2. 核对线上清单的提交和摘要，逐文件回读，对照脚本与 Worker 的原始和带版本参数的 URL。检查四个预览、浏览器控制台、世界库、工程导出、编辑、触摸和实际运动。
3. 严重回归时，在同一已审查的 main 提交上开启 rollback_091 再次触发部署。恢复 0.9.1 原始文件和清单，保留四个预览，复核全部五个入口。旧标签不可移动，修复经新 PR 发行新版本。

| Path | Version |
| --- | --- |
| preview/toposemantics/ | 0.10.0-alpha.2 |
| preview/spatial-cognition/ | 0.10.0-alpha.3 |
| preview/convergence/ | 0.10.0-beta.1 |
| preview/convergence-rc/ | 0.10.0-rc.1 |

# Pages deployment and recovery · 部署与恢复

Use **Verify and deploy** on `main`. Set `expected_sha` to the full reviewed commit and leave `rollback_091` off for a normal deployment. Push and pull request builds cannot publish. The Pages environment records the deployment.

1. From a clean checkout, install the locked dependencies and build the site. Follow the [source disclosure steps](release-0.13.0.md#rebuilding-the-published-root) to stage the source link before stamping the manifest. Keep this exact tree for release checks.
2. Rehearse both builds with GitHub CLI available. Run `python tools/preview.py pages-candidate` and `python tools/preview.py pages-recovery --rollback-091`. Neither destination may exist. The script verifies the pinned archives, manifests and file digests before copying the five snapshots below. The separate `--rollback-010` option is available only in the script.
3. From the deployed revision, run `node tools/verify-deployment.js https://styayur.github.io/V2Wpro/ PROOF/live`. This checks the commit, version and file hashes using the commit as the query parameter. Compare the live manifest digest with the release record. Also check bare URLs, the versioned URLs referenced by the live page, the worker, all five preview manifests and the browser console. Exercise the library, editing, export, touch and flight.
4. For a severe regression, dispatch the reviewed main revision again with `rollback_091` enabled. This restores the 0.9.1 root and preserves five previews. Compare the root against the pinned 0.9.1 files, then recheck each preview. Keep existing tags intact and release the fix through a new PR.

在 `main` 手动触发 **Verify and deploy**。将已审查的完整提交填入 `expected_sha`。正常部署关闭 `rollback_091`。推送及 PR 构建不会发布，部署记录见 Pages 环境。

1. 在干净的工作区按锁文件安装依赖、构建网站。按[源码披露步骤](release-0.13.0.md#rebuilding-the-published-root)加入源码入口后再生成清单。发行复验须使用同一份产物。
2. 安装 GitHub CLI，在两个尚不存在的目标路径上运行上面的 Python 命令，分别演练发布和回滚。脚本核验归档、清单和文件摘要后复制下表五个快照。`--rollback-010` 只供脚本使用。
3. 切到实际部署的提交，运行上面的核验命令。它用提交号作查询参数，检查提交、版本和逐文件摘要。另行比对线上清单与发行记录，检查无参数网址、页面实际引用的带版本参数的网址、工作线程、五个预览清单和浏览器控制台。试用世界库、编辑、导出、触控和飞行。
4. 严重回归时，在已审查的主线提交上开启 `rollback_091` 再次触发。以固定的 0.9.1 文件核对恢复后的根站，再逐个检查五个预览。保留已发标签，通过新 PR 修复并另发新版。

| Path | Version |
| --- | --- |
| preview/toposemantics/ | 0.10.0-alpha.2 |
| preview/spatial-cognition/ | 0.10.0-alpha.3 |
| preview/convergence/ | 0.10.0-beta.1 |
| preview/convergence-rc/ | 0.10.0-rc.1 |
| preview/convergence-stable/ | 0.10.0 |

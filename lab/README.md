# Morphogenesis Lab

从机体与运动约束出发生成可探索的世界。这个目录和现有 WorldIR 引擎独立，导出的包使用既有 hybrid-world v1。先看 [中文研究报告](experiments/REPORT.zh-CN.md) 和 [人工试飞记录表](experiments/PLAYTEST.zh-CN.md)。

## 预览和试飞

只预览世界时，在 V2Wpro 中运行下方命令即可。复现三仓实验时，使用单独的工作副本，按[联合报告的功能快照](experiments/REPORT.zh-CN.md)固定版本。实验室、运动验证和游戏脚本分别对应 V2Wpro `7ece89f`、Jielliuq `bacda9c`、Skimmer-Scraper `b1cecaaf`。当前主线打出的包可能与下方的 0.6.0-alpha.1 不同。使用 Node 24 和各自的锁文件。在 V2Wpro 根目录运行以下命令。

```sh
npm ci
npm run lab
```

打开 [本机实验室](http://127.0.0.1:4390/)。默认为天穹群岛 16838。可在对照种子中输入 72271，切换俯视和飞行拓扑。选择种子档案中的同类世界会保留上一份默认参数预览以便并排比较。目标边数留空时用各方法的默认设置，输入 3 至 20 可覆盖目标。预览地址包含生成参数，可收藏。碰撞体视图直接读取包内独立 GLB。下载按钮对应已经显示的结果，修改表单后需重新生成。服务仅监听本机，保留最近五份预览，过期后重新生成即可下载。

- 选 GLB 下载视觉模型。需要实际试飞时下载 hybrid-world 并解压到空目录。
- 在上述 Skimmer-Scraper 实验副本中运行 `npm ci`、`npm run dev`，打开 [实验入口](http://127.0.0.1:5173/?lab)。选择直接含 manifest.json 的目录，核对世界名、种子和 EXPERIMENTAL / Legacy 标记。选择自由飞行。默认键位空格捕获，再按脱离。可从世界库返回发行世界。
- 档案分成原始对照与探针复筛两组。原始对照有意保留筛查高分、飞行受阻的对象。探针复筛只展示当前世界和方法的候选。更换配方后，旧运动记录仅在完整包哈希相符时显示。所有资格都必须单独审查。

## 生成单个包

以下 PowerShell 示例假定三个仓库是同级目录，变量 OUT 指向一个全新的仓库外实验目录。为保护旧记录，命令要求新的输出路径。

```powershell
$V2W = (Get-Location).Path
$J = (Resolve-Path ../Jielliuq).Path
$S = (Resolve-Path ../Skimmer-Scraper).Path
$OUT = Join-Path ([IO.Path]::GetTempPath()) ("morph-" + [guid]::NewGuid())
New-Item -ItemType Directory $OUT
node tools/lab-export.js celestial-archipelago ridge 16838 "$OUT/islands"
node tools/lab-export.js luminous-subterra lsystem 16838 "$OUT/cave"
foreach ($n in 1000,16838,72271) {
  node tools/lab-export.js silk-expanse grammar $n "$OUT/silk-$n"
}
node tools/lab-screen.js --theme silk-expanse --method adaptive --seeds 10 --measure --out "$OUT/sweep.json" --archive "$OUT/archive.json"
```

导出命令最后可以附加目标边数。每个包目录有清单及五个资源。旁边的 recipe.json 和 inspection.json 记录参数与测量，保持在包外。未指定 `--measure` 的快筛不选入档案。

## 使用已安装的运动包

在 Jielliuq 运行 `npm ci`、`npm run build` 和 `npm test`。以下命令在仓库外安装归档，单独运行验证脚本。与冻结宿主的配对复核见 Jielliuq 的 acceptance/morphogenesis-lab。

```powershell
Push-Location $J
npm pack --silent --pack-destination "$OUT"
Pop-Location
$HOST_DIR = "$OUT/solver"
New-Item -ItemType Directory "$HOST_DIR/verification" -Force
Copy-Item "$J/verification/lab-flight.mjs","$J/verification/lab-envelope.mjs","$J/verification/verdant-world.mjs" "$HOST_DIR/verification"
Push-Location "$HOST_DIR"
npm install --no-save --package-lock=false "$OUT/jielliuq-0.6.0-alpha.1.tgz"
Pop-Location
$probe = "$HOST_DIR/verification/lab-flight.mjs"
node $probe "$OUT/islands" "$OUT/probe" "$V2W/lab/core/envelope.js"
```

## 重做实验

在 V2Wpro 根目录按顺序运行。扩展组的前十个与试验组相同。验证组仅在参数冻结后运行。批量验证存储逐步重放，预留仓库外空间。LAB_JOBS 可设置 1 到 8 个本机验证进程，默认为 1。

```powershell
node tools/lab-study.js pilot "$OUT/pilot"
node tools/lab-motion.js "$OUT/pilot" $probe "$OUT/motion-pilot"
node tools/lab-study.js expand "$OUT/expand"
node tools/lab-study.js holdout "$OUT/holdout"
node tools/lab-report.js "$OUT" "$OUT/report"
$env:LAB_JOBS = "4"
foreach ($stage in "expand","holdout") {
  node tools/lab-motion.js "$OUT/$stage" $probe "$OUT/ordered-$stage"
}
$ROOT = "$OUT/ordered-expand"
$B = "$OUT/browser"
Push-Location $S
npx --no-install playwright install chromium
node scripts/lab-keyboard.mjs "$OUT/keyboard" "$ROOT/celestial-archipelago-ridge-16838/package"
node scripts/lab-suite.mjs "$ROOT" "$B"
Pop-Location
```

七批 Chromium 输入里含有故意保留的反例。批量脚本非零退出仍写 statuses.json、summary.json 和各批次 flight.json。若运行被中断，应先核实批次是否齐全。下列汇总严格检查包身份。输出在实验目录，人工审核后才纳入下一版档案。

```powershell
$logs = "instant","web-final","web-5","web-timing","web-check","return-final","web-ranked" | ForEach-Object { "$B/$_/flight.json" }
node tools/lab-evidence.js "$OUT" "$OUT/joint" @logs
npx --no-install playwright install chromium firefox
node tools/lab-browser.js "$OUT/view"
node tools/lab-determinism.js "$OUT/chromium.json"
node tools/lab-determinism.js "$OUT/firefox.json" firefox
npm test
```

用 FFmpeg 重放代表性飞行，可将 FFMPEG 环境变量指向其可执行文件。影片按模拟时间生成，保存位置与阶段校验结果，不能用来判断帧率。

```powershell
Push-Location $S
node scripts/lab-video.mjs "$OUT/movie" "$B/return-final/flight.json" return "$ROOT/celestial-archipelago-ridge-16838/package" "$B/web-final/flight.json" branch "$ROOT/silk-expanse-grammar-72271/package" "$B/web-final/flight.json" via-e1 "$ROOT/luminous-subterra-lsystem-16838/package"
Pop-Location
```

原始包、视频、网页截图全集、浏览器配置和逐步输入不应批量纳入版本控制。保留失败并区分没有运行、运行受阻、通过局部检查和正式合格。

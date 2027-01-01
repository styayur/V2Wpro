# Curvogenesis 0.6.0 · Continuum District

Continuum District is an original, finite static place for free exploration. A rose arcade compresses the approach; a broad celadon courtyard opens sight lines; twin promenades branch toward a rising ribbon, a helical belvedere and a sky bowl. Arches, balconies and continuous edges establish rhythm and landmarks without checkpoints, compulsory races or missions.

连续体城区以缎带墙、螺旋塔、天空碗、流动枢纽、飞行拱廊和空中庭院组织收束、开放、转折、攀升及释放。几何与原创建筑规则采用 MIT 许可证。世界保持有限、静态和离线可用。

## Reproduce / 复现

The checked-in delivery is seed 334458, rule revision 7. The recipe consumes `contracts/jielliuq-surface-flow.json`, exported from Jielliuq 0.5.0. The source digest is checked rather than inferred from a version label. Generate into a fresh prefix to preserve previous evidence:

```sh
npm ci
node -e "require('node:fs').mkdirSync('.v2w', {recursive:true})"
node tools/build-continuum.js 334458 contracts/jielliuq-surface-flow.json .v2w/continuum-new
npm test
npm run build
```

The command refuses to replace existing output. `examples/continuum.manifest.json` binds the WorldIR and GLB bytes to the capability contract. A development manifest is not a release qualification certificate.

## Architecture from flight / 飞行反馈

The generator uses swept sections, shared socket frames and explicit route connections. Diagnostics measure clearance, curvature, predicted speed, route length, connectivity and recovery space. Landmark identity and visual rhythm are authored design decisions, not objective performance scores.

The original rule 5 obstacle handoff lost support on the Helix route. Rule 6 still exposed balcony contact loss and low approach clearance. Rule 7 corrects the balcony geometry and Helix approach while preserving those failed worlds and trajectories. The development experiment reports 18 routes and seven connections; four frozen holdout seeds are measured separately. Predictions and actual Jielliuq trajectories remain distinct, and Skimmer flight diagnostics must complete the downstream feedback loop.

Motion Inspector consumes the exported `flight-diagnostic-2` report. Select the exact world and seed corresponding to its asset digest. Do not compare a changed recipe with an old recording as if they had identical geometry.

## Compatibility / 兼容性

WorldIR remains 2.0. Existing Topogenesis and Cosmotheque deliveries retain their original interpretation. The new `continuumRecipe` extension carries bounded architectural parameters and a digest-bound finite-static capability profile. Unknown, dynamic, transformed or streaming geometry does not acquire Surface Flow support by naming the extension.

Issue #96's original S-curve remains outside the accepted asset set. At this checkpoint the candidate was still under review. See the [subsequent v0.6.0 release](https://github.com/styayur/V2Wpro/releases/tag/v0.6.0) for the published files. Real-GPU, human flight, physical controller and final merged-source qualification each need separate evidence.

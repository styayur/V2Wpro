# Calibrated two-view registration with uncertain optical depths

This is a separate offline experiment. It leaves the 0.15 SDK, editor and
released archives untouched. Its output is evidence for editing a design.
The reference camera supplies the coordinate system. Absolute metres,
category, safety and hidden geometry remain unknown.

## Try a pair of local inputs

Use Python 3.11+, NumPy, SciPy, Pillow and opencv-python-headless in a
virtual environment. Install the repository's Node dependencies with
`npm ci`. No weights or tensor runtime are needed for this path.

```sh
python experiments/import-overlap.py a.jpg a.depth.json b.jpg b.depth.json proposal
```

Both frames need the same pixel dimensions after registration to the
inferred depth packets described in [the existing importer](../tools/register-rgbd.py).
Use a static scene, calibrated intrinsics and optical Z in consistent
units. The two camera centres must move appreciably. An optional packet
`sha256` must match its photograph. Sources are left untouched. A new
directory is created only after reciprocal patch support and coast rule
extraction. Exit 2 means abstention. Do not reuse aligned packets as raw
inputs. Select the two resulting `.depth.json` files and the
`.pairs.json` together under **Infer coast rules** or **Spatial relationships**
in the 0.15 editor. Byte identities bind the proposal to these exact files.

* The default fits free rotation from multiple starting points. Use
  `--parallel` only for equal orientations known independently of the
  fitted pair. It allows translation along any axis.
* `--local` requires a spatial scale estimate that improves held-out
  optical-depth errors. It refuses when support is inadequate. The
  target packet already includes this correction. The importer must
  apply no further scale to it.
* `--half` changes the geometry grid of **both** packets after pose
  fitting. One point uses four depths spanning at most 6% of the minimum
  valid Z. It drops discontinuities and holes, halves focal lengths and
  transforms pixel centres. Thin features may disappear. Compare this
  setting separately from the native grid.

## What is tested

The [original room](register-room.py) gives six pairs, with two textures,
three lateral offsets and known field of view. RGB is analytic. Depth in
the research exercise is genuinely estimated. These six pairs share one
scene and two reference images. They provide a regression test with very
limited independence. The three older estimators still run on the same
predictions. The [earlier repeat](https://github.com/styayur/V2Wpro/actions/runs/53102092199)
admitted 1/6 rigid, 2/6 global and 2/6 regional. In the
[first overlap trial](https://github.com/styayur/V2Wpro/actions/runs/53102831007)
a single free-rotation initialization admitted 5/6 poses, with reciprocal
editable patches on 4/6. Given parallel cameras, 6/6 and 5/6 respectively.
The weak +0.48 case had only 9/26 valid held matches in the free fit.
The textured −0.48 pair admitted a pose but yielded zero mutual links in
both variants. Translation error reached 0.123 in reference units.

The newer comparison retains both variants, adds free multi-start and
reports raw and corrected patch counts independently. Two extra stress
cases rotate already estimated RGB and depth together. These are warped
observations with known intrinsics, separate from the six original pairs.
Only the evaluator sees camera displacement and rotation. Its additional
`oracleSimilarityError` applies the median ratio of analytic to estimated
reference Z **after fitting** to isolate global scale bias. Neither that
ratio nor the pose error enters the solver or exporter. `links` counts
mutually supported patches. `editable` counts coast-rule components in a
document containing such support. The counts answer different questions.

## Evidence and refusal

A reciprocal SIFT match is refined by bidirectional optical flow and
checked for return error, depth continuity and repeated orientations.
Each 8-pixel source block is held out once in four folds. Independent
one-sided optical fits test the pose against its inverse. Each joint fit
uses Cauchy losses on two projected image errors, an epipolar residual and
3D separation divided by mean optical depth. Pixel uncertainty increases
with parallax. Multi-start compares bounded training losses. Rotation is
free even for the start supplied by the translation-only solver.

A held vote requires at least 2 pixels of parallax, at most 5% relative
3D discrepancy **before** ray adjustment, epipolar error at most 1.25
pixels and two reprojections below the parallax-dependent limit. Two
uncertain depths then move along the original measured rays under priors.
A move of 8% or more invalidates the vote. The resulting sparse anchors
are conditioned on held-out pose estimates. They do not supply an
independent accuracy test. The SDK performs its own rigid consensus,
bidirectional projection and patch extraction on the dense maps.

The estimate refuses low texture or motion, flat depth, sparse support,
fewer than 12 votes or a minority of votes, inadequate spatial coverage,
excessive inverse error, divergent fold estimates, implausible scale or
inadequate parallax. Multi-start checks dominant regional conflicts.
The local scale model uses at most 24 nearby samples in image space
and log depth, a zero prior and a correction capped at ±0.075 log units.
It requires a 20% reduction in capped mean absolute log error and a
better 90th percentile on held blocks. Unobserved depths stay absent.

## Scope and sources

The implementation is independent. The [WorldMirror-3 window aligner](https://github.com/Wang-pengfei/WorldMirror-3/blob/main/wm_common/align/window_loop_sim3.py)
informed the depth-normalized overlap test and the use of closure. This
pairwise study tests inverse directions and folds. It does not implement
that project's multi-window graph or use its network or weights.

[The isolated workflow](../.github/workflows/estimated-coast.yml) checks
the [MoGe source](https://github.com/microsoft/MoGe/tree/7ff472ddecc2f05fa2efc5396337b3e0de5f7247)
and pinned [MoGe-2 ViT-S model card](https://huggingface.co/microsoft/moge-2-vits-normal/tree/3e105a1bb4e1b8e432f7533703854b9397fd8905).
The weight is CC BY-NC-SA 4.0. This noncommercial CPU experiment runs in
a temporary job. The job uses in-memory pairs, never invokes the file
exporter, and retains aggregate errors, counts and refusal reasons only.
No weights, predictions, correspondence coordinates or images are part
of the report or the editor. Check rights to your own inputs independently.

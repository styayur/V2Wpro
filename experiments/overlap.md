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
inferred depth packets read by [the existing importer](../tools/register-rgbd.py).
A packet is JSON with `origin="inferred"`, a `backend` name, pixel
`width`, `height`, positive `fx` and `fy`, `cx`, `cy` and a row-major
`depth` array. The optical axis points along positive Z and the pixel
origin is at the top left. Use zero for missing Z. Pixel coordinates
address centres. Optional `confidence` has one value in [0,1] per depth.
An uncalibrated image, strong radial distortion or a change of zoom can
invalidate the comparison. Rectify first and use similar focal lengths.
Each depth input is limited to 24 MB and 1,048,576 pixels.
Use a static scene, calibrated intrinsics and optical Z in consistent
units. The two camera centres must move appreciably. An optional packet
`sha256` must match its photograph. Sources are left untouched. A new
directory is created only after reciprocal patch support and coast rule
extraction. Exit 2 means abstention. Do not reuse aligned packets as raw
inputs. Select the two resulting `.depth.json` files and the
`.pairs.json` together under **Infer coast rules** or **Spatial relationships**
in the 0.15 editor. The matching-view count reflects actual mutual support.
The SDK uses fixed absolute
rigid-consensus tolerances. The benchmark optical depths are numerically
on the order of metres. Millimetre-valued or normalized maps need a
consistent change of numeric units before testing.
The editor counts regional corrections applied inside its own parser.
An offline correction has already been applied, so that counter stays at
zero. Inspect the target packet's `overlap` object for its source hashes,
grid change, global scale and local field flag. Byte identities bind the proposal to these exact files.

* The default (`surface`) fits free rotation from multiple starting points,
  checks dense observations when tracks are sparse and uses the local field
  only when the held tests support it. `--global-only` disables that field.
  `--adaptive` also tests a nested zero-rotation model with a complexity
  penalty on sparse pairs. It can miss small rotations. Use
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
limited independence. The methods evolved in response to failures on this
same scene. The counts measure regression behaviour, with no estimate of
generalization to new rooms or real photographs. The three older estimators still run on the same
predictions. The [earlier repeat](https://github.com/styayur/V2Wpro/actions/runs/53102092199)
admitted 1/6 rigid, 2/6 global and 2/6 regional. In the
[first overlap trial](https://github.com/styayur/V2Wpro/actions/runs/53102831007)
a single free-rotation initialization admitted 5/6 poses, with reciprocal
editable patches on 4/6. Given parallel cameras, 6/6 and 5/6 respectively.
The weak +0.48 case had only 9/26 valid held matches in the free fit.
The textured −0.48 pair admitted a pose but yielded zero mutual links in
both variants. Translation error reached 0.123 in reference units.

The [multi-start trial](https://github.com/styayur/V2Wpro/actions/runs/53103757616)
kept the 5/6 free poses and the weak +0.48 refusal. In the textured −0.48
pair its local field reduced mean capped log error from 0.0288 to 0.0073
and restored one native-grid link. The half-grid method lost the textured
+0.48 link under global scale alone. The opposite-motion split fooled the
early single-start and parallel fits. The regional consistency check in
the multi-start fit rejected that case. This check is also applied by
the current exporter with `--parallel`.

The current comparison retains the earlier methods and reports raw and
corrected patch counts independently. Four extra stress
cases rotate already estimated RGB and depth together. These are warped
observations with known intrinsics, separate from the six original pairs.
Only the evaluator sees camera displacement and rotation. Its additional
`oracleSimilarityError` applies the median ratio of analytic to estimated
reference Z **after fitting** to isolate global scale bias. Neither that
ratio nor the pose error enters the solver or exporter. `links` counts
mutually supported patches. `editable` counts coast-rule components in a
document containing such support. The counts answer different questions.

## Camera model

Let A and B be points obtained by multiplying optical depths by calibrated
rays whose third coordinate is one. The target-to-reference transform
predicts `A ≈ s R B + t`. The two projected points use `s R B + t`
and `Rᵀ(A − t)`. Depth comparison uses

    ||s R B + t − A|| / ((A.z + s B.z) / 2).

Displacement along a ray changes the projected shift more for large
parallax. The reprojection error scale is 0.6 plus 0.055 times parallax,
both in pixels. The independent reverse fit `Q, u` should make `R Q`
near identity and `t + s R u` near zero. The translation closure limit
is 1.5% of median training optical depth, the rotation limit 1.2°.
Multiplying observations and translation by the same global gain leaves
this geometry unchanged. The editor still has fixed numeric tolerances.

For a held match let p be its first unit-Z ray, and q the second such
ray rotated by R. The reconciled depths a and b minimize

    ||a p − b q − t||² + 0.05² ((a − A.z)² + (b − s B.z)²).

The diagonal terms of the two-by-two normal matrix are the squared
ray lengths plus the depth prior. Its off-diagonal is −p·q. This is a
regularized geometric estimate and supplies no calibrated uncertainty
interval. Uncorrected held data still determine eligibility.

## Final six-pair comparison

[Run 53104509170](https://github.com/styayur/V2Wpro/actions/runs/53104509170)
at [56d95cb](https://github.com/styayur/V2Wpro/tree/56d95cba1bfeefc84e0f1763926562e639a6fe46)
used the same camera solver and 0.15 SDK as this importer.
[Measurements](overlap-results.md) include each older method, all
admissions, additional rotation stress cases and all negative controls.
Use the `estimated-pair-aggregates` ZIP from that run. Its SHA-256 is
`e44e51f58065581c35b5a385a8688293aab327d1e5c38dccd5da14a20f8e6de1`.

```sh
python experiments/summarize-overlap.py estimated-pair-aggregates.zip | cmp - experiments/overlap-results.md
```

The default free fit admitted five of six original pairs with editable
overlap. On weak +0.48, direct probes reduced the maximum rotation
spread from 20.62° to 4.87° but kept only 9/26 held matches. The solver
still abstained. The same probes improved the analytic regression, so
a clean depth study alone would give an optimistic impression.

The explicit `--adaptive` strategy admitted 6/6 poses and 6/6 native-grid
imports. Global scaling alone gave 5/6 imports. On every original weak
pair, all four folds chose the zero-rotation explanation. The test
cameras actually translate without rotating, which favours this prior.
The rich pairs reused unconstrained multi-start. Median raw position
error was 0.0278, maximum 0.1066 and maximum rotation error 0.3205°.
The rich −0.48 local field restored two links here, compared with one
in the preceding run. Counts at patch boundaries can vary between CPU
runs. There is no evidence that all six poses recover metric scale.

Both free surface refinement and adaptive fitting abstained on the two
weak rotated stress cases, admitted the two rich ones and rejected all
six negative controls. A hard parallel assumption admitted none of the
four rotations. This is a development regression on the same six pairs
used to inspect failures. Generalization to unseen data remains unmeasured.

## Evidence and refusal

A reciprocal SIFT match is refined by bidirectional optical flow and
checked for return error, depth continuity and repeated orientations.
Each 8-pixel source block is held out once in four folds. Independent
one-sided optical fits test the pose against its inverse. Each joint fit
uses Cauchy losses on two projected image errors, an epipolar residual and
3D separation divided by mean optical depth. Pixel uncertainty increases
with parallax. Multi-start compares bounded training losses. Rotation is
free even for the start supplied by the translation-only solver.

Below 100 observations, `surface` adds a bidirectional direct check.
The solver excludes neighbourhoods around the held tracks from its probe
grid. Each hypothesis reprojects depth and smoothed intensity into the
other camera. Holes and out-of-frame probes incur a fixed penalty. The
best free candidate is refined by joint continuous optimization with
bounded intensity and log depth residuals. The alternative `adaptive`
fit compares an equal-orientation explanation using a penalty of
3 log N for the three rotation parameters. This is a heuristic with a
weak-independence assumption. The two sparse methods reuse `multi`
unchanged above the track threshold.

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
inadequate parallax. The export path checks for conflicting motion
only with 100 or more tracks, in quadrants with at least 24 observations.
Small moving objects can pass this check. Sparse views need review.
The local scale model uses at most 24 nearby samples in image space
and log depth, a zero prior and a correction capped at ±0.075 log units.
It requires a 20% reduction in capped mean absolute log error and a
better 90th percentile on held blocks. Unobserved depths stay absent.

## Recheck the editor

```sh
python experiments/overlap-controls.py
python experiments/overlap-check.py --sample-dir playtest/overlap
python experiments/overlap-check.py --browser /path/to/google-chrome
```

The controls exercise a repeated floor, contradictory motion, missing
depth, a textureless frame and half-grid discontinuities. Their depths
are analytic. Their counts can vary with OpenCV. The second command
creates synthetic photographs, simulated biased depth
files and a directly importable `playtest/overlap/proposal` directory.
It requires a new directory. Omitting `--sample-dir` keeps all fixtures
temporary. This is an analytic exercise with smooth artificial bias.
It tests a stationary refusal, an image digest mismatch and local scale
correction. The optional headless check bundles the unmodified browser
control, selects all three files, changes bay spacing to 31.25 in the
actual form and checks the build callback. A wrong registration hash
must suppress the build action. This test exercises the interface and
its parser. It does not measure rendering or establish hardware support.

A local CPU check with OpenCV 5.1.0 and the analytic room found 26
tracks on the weak repeated-floor pair. The sparse multi-start fit had
11 held votes and a maximum fold rotation spread of 20.68°. Direct
image and depth probes raised that to 17 votes and reduced spread to
0.045°. Two oppositely moving image regions gave 301 of 556 votes but
failed the quadrant test. The continuously biased example provided
four mutual links and four editable components, with capped held log
depth error falling from 0.01708 to 0.00864. These numbers are separate
from all model measurements. In headless Chromium 156.0.8078.79 the
unmodified coast form matched 1/1, generated with spacing 31.25 and
rejected a registration with a substituted current digest. The first
negative test exceeded a 30-second automation timeout while resending
both complete depth files under load. The successful repeat kept the
already selected local files and replaced only the registration. This
is a software browser check with no hardware rendering measurements.

## Scope and sources

The original scripts added here carry the repository [MIT grant](../LICENSE).
The web application bundled in memory for testing retains its
[AGPL-3.0-only terms](../web/LICENSE). No browser bundle is redistributed.
Outputs preserve the rights and restrictions of the underlying inputs.
The tool does not grant any rights to photographs, depth estimates,
derived packets or reconstructions. Use only material you may process.
Any transfer or publication requires your own review of the source terms.

The implementation is independent. For comparison, the official
[Direct Sparse Odometry residual](https://github.com/JakobEngel/dso/blob/7b0c99f01d238f801c625beaff90240bcb007198/src/FullSystem/Residuals.cpp#L185-L220)
models affine exposure changes and robust photometric weighting.
Our image comparison assumes stable brightness, uses blurred intensities
and includes optical depth. Strong exposure changes can invalidate it.
No DSO code is included. The [WorldMirror-3 window aligner](https://github.com/Wang-pengfei/WorldMirror-3/blob/bd53ee7d7c2c3f686139675b4e5182374fce0831/wm_common/align/window_loop_sim3.py)
informed the depth-normalized overlap test and the use of closure. This
pairwise study tests inverse directions and folds. It does not implement
that project's multi-window graph or use its network or weights.

[The separate research workflow](https://github.com/styayur/V2Wpro/blob/56d95cba1bfeefc84e0f1763926562e639a6fe46/.github/workflows/estimated-coast.yml) checks
the [MoGe source](https://github.com/microsoft/MoGe/tree/7ff472ddecc2f05fa2efc5396337b3e0de5f7247)
and pinned [MoGe-2 ViT-S model card](https://huggingface.co/microsoft/moge-2-vits-normal/tree/3e105a1bb4e1b8e432f7533703854b9397fd8905).
The weight is CC BY-NC-SA 4.0. This noncommercial CPU experiment runs in
a temporary job. The model phase passes pairs in memory and never calls
the file exporter. Only the separate analytic check exports temporary
fixtures. The retained model report contains aggregate errors, counts
and refusal reasons only.
No weights, predictions, correspondence coordinates or images are part
of the report or the editor. Check rights to your own inputs independently.

## When the camera turns in an architectural interior

For two calibrated views close to **the same three orthogonal axes**,
try `--rectilinear`. This option uses a single relative depth gain and
cannot be combined with `--local`, `--parallel` or `--adaptive`. It is
intended for weakly textured walls and floors with visible perspective.
For a free camera, vegetation, repeated signage or streets with several
grids use the free model. The axis assignment can be wrong even when
there are many straight edges. A known focal length is required.

The [calibrated three-line reference](https://github.com/cvg/VP-Estimation-with-Prior-Gravity/blob/main/vp_estimation_with_prior_gravity/estimators/calibrated_3lines.cpp)
recovers directions by intersecting interpretation planes. See also
[VP Estimation with Prior Gravity](https://arxiv.org/abs/2308.10694)
and [LIMAP](https://github.com/cvg/limap) for line-based scene constraints.
Our local fit uses OpenCV line segments, no gravity sensor and no weights.
For rays through a segment's endpoints, the unit cross product n is the
normal of its interpretation plane. A world direction d parallel to
that segment must satisfy n·d = 0. At the unit midpoint bearing r,
divide n·d by the projected length √max(0.02, 1−(r·d)²), then multiply
by segment length in pixels. This approximates the transverse endpoint
drift. Fit the nearest of three rotated axes with a Cauchy loss at
successively smaller scales. Require at least three votes per axis,
70% of detected long-line length within one pixel, a conditioned fit
and a rotation of at most 12 degrees from the supplied axis order.
The relative rotation R = A Bᵀ maps the target to the reference frame.

Search for matches in both the original images and a rotation-compensated
image with homography K R K⁻¹ in target pixel coordinates. Deduplicate in
the two original grids. Read original Z again, rotate the measured rays
and solve translation and relative depth gain using the same four-way
block checks. Rotate the reconciled anchors back before export. The
orientation prior uses image lines from the whole frame. The held checks
measure prediction of point tracks conditional on that prior. They do
not validate an independent rotation estimate or prove an orthogonal
scene. Missing structure, pure rotation or insufficient support can
produce `UNKNOWN`.

[Independent depth inference](https://github.com/styayur/V2Wpro/actions/runs/53112791040)
used [this code](https://github.com/styayur/V2Wpro/tree/67b7e1bba7c17cb5ba14197f0d5b5dcddaa54734/experiments).
It kept the previous tests and also ray-cast two rotated RGB images
before running MoGe-2 separately on each one. Here each count requires
a recovered pose, reciprocal patch support and an editable component.

| Observations | Adaptive | Rectilinear | Rectilinear position error | Rotation error |
| --- | --- | --- | --- | --- |
| Original weak texture | 3/3 | 3/3 | 0.0074–0.0325 | 0.032–0.124° |
| Weak texture, warped estimates | 0/2 | 2/2 | 0.0174, 0.0245 | 0.040°, 0.110° |
| Weak texture, freshly rendered | 1/2 | 2/2 | 0.0350, 0.0272 | 0.144°, 0.167° |
| Rich texture, original and warped | 5/5 | 0/5 | — | — |

Both methods declined all six controls under both textures. The rich
texture ruled out a common axis system under the line checks, so we keep
this as a separate opt-in model. The fresh projections still come from
the same room, with rotation vector (0.025, 0.05, −0.014) radians and
offsets +0.48 and −0.48. Errors use raw reference units. The target image
does not determine absolute scale. These observations say nothing about
a new room or a real camera. Aggregate JSON SHA-256
`d6c642aea5839d9e99501bf43ee71483a82718f6c916cf8386fb511a709222d7`.

To exercise the local exporter without a model, run
`python experiments/overlap-check.py --sample-dir playtest/overlap`
with a new output directory. Import the three files from
`turn-proposal` together in the editor. These depths use a simulated
bias. No inferred model outputs or weights enter the export test.

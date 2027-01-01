# Two-view regression measurements

These are aggregate measurements on one analytic room with estimated
depth. Each grid count is the number of pairs yielding a reciprocal link
and editable components in the existing 0.15 SDK. Global uses one scale
at native resolution. Default applies a spatial field whenever it passes
the held-out tests, even when it costs links. Half changes the sampling
grid of both cameras with the same field rule. Legacy rows evaluated for
pose alone have no grid counts.

Errors refer to accepted estimates only. Position compares raw reference
units against the generating displacement, with unknown absolute scale.
The oracle column applies an evaluation-only reference scale. Direction
and rotation use degrees. The warped inputs are reprojected estimates.
The surface and adaptive methods share the multi-start fit with dense
tracks. The Equal folds column counts zero-rotation selections out
of four trials. A dash means the choice was not evaluated or no estimate
was available. See [assumptions and methods](overlap.md).

Aggregate JSON SHA-256 `742905d3601384bde9295eb5c13624ae666e63a5fb955d3694bcbddd437a7117`. Torch 2.16.0+cpu, OpenCV 5.1.0.

## Original

| Method | Poses | Global grid | Default grid | Half grid | Median position | Max position | Max rotation ° |
|---|---|---|---|---|---|---|---|
| rigid | 1/6 | — | — | — | 0.0530 | 0.0530 | 0.4451 |
| global | 2/6 | — | — | — | 0.0426 | 0.0530 | 0.4451 |
| regional | 2/6 | — | — | — | 0.0426 | 0.0530 | 0.4451 |
| parallel | 6/6 | 5 | 5 | 6 | 0.0314 | 0.1227 | 0.1483 |
| free | 5/6 | 4 | 5 | 5 | 0.0893 | 0.1066 | 0.6494 |
| multi | 5/6 | 4 | 5 | 5 | 0.0893 | 0.1066 | 0.6494 |
| surface | 5/6 | 4 | 5 | 5 | 0.0894 | 0.1066 | 0.6663 |
| adaptive | 6/6 | 5 | 6 | 6 | 0.0278 | 0.1066 | 0.3205 |

| Strategy | Input | Offset | Held support | Equal folds | Position | Rotation ° | Direction ° | Oracle error | Links | Components |
|---|---|---|---|---|---|---|---|---|---|---|
| surface | weak | 0.12 | 61/71 | — | 0.0111 | 0.0795 | 0.5366 | 0.0080 | 1 | 1 |
| adaptive | weak | 0.12 | 61/71 | 4 | 0.0050 | 0.0265 | 1.8531 | 0.0039 | 1 | 1 |
| surface | weak | 0.48 | held overlap | — | — | — | — | — | — | — |
| adaptive | weak | 0.48 | 16/26 | 4 | 0.0102 | 0.0125 | 0.7728 | 0.0086 | 3 | 3 |
| surface | weak | -0.48 | 14/21 | — | 0.0917 | 0.6663 | 4.4133 | 0.0815 | 4 | 4 |
| adaptive | weak | -0.48 | 14/21 | 4 | 0.0362 | 0.1483 | 2.9891 | 0.0283 | 4 | 4 |
| surface | rich | 0.12 | 771/797 | — | 0.0194 | 0.1357 | 2.1048 | 0.0113 | 4 | 4 |
| adaptive | rich | 0.12 | 771/797 | — | 0.0194 | 0.1357 | 2.1048 | 0.0113 | 4 | 4 |
| surface | rich | 0.48 | 531/559 | — | 0.0894 | 0.3205 | 1.0381 | 0.0258 | 3 | 3 |
| adaptive | rich | 0.48 | 531/559 | — | 0.0894 | 0.3205 | 1.0381 | 0.0258 | 3 | 3 |
| surface | rich | -0.48 | 403/576 | — | 0.1066 | 0.1875 | 1.1950 | 0.0102 | 2 | 2 |
| adaptive | rich | -0.48 | 403/576 | — | 0.1066 | 0.1875 | 1.1950 | 0.0102 | 2 | 2 |

## Warped

| Method | Poses | Global grid | Default grid | Half grid | Median position | Max position | Max rotation ° |
|---|---|---|---|---|---|---|---|
| parallel | 0/4 | 0 | 0 | 0 | — | — | — |
| free | 2/4 | 1 | 2 | 2 | 0.0993 | 0.1101 | 0.3235 |
| multi | 2/4 | 1 | 2 | 2 | 0.0993 | 0.1101 | 0.3235 |
| surface | 2/4 | 1 | 2 | 2 | 0.0993 | 0.1101 | 0.3235 |
| adaptive | 2/4 | 1 | 2 | 2 | 0.0993 | 0.1101 | 0.3235 |

| Strategy | Input | Offset | Held support | Equal folds | Position | Rotation ° | Direction ° | Oracle error | Links | Components |
|---|---|---|---|---|---|---|---|---|---|---|
| surface | weak | 0.48 | no optical pose | — | — | — | — | — | — | — |
| adaptive | weak | 0.48 | no optical pose | — | — | — | — | — | — | — |
| surface | weak | -0.48 | fold disagreement | — | — | — | — | — | — | — |
| adaptive | weak | -0.48 | fold disagreement | 0 | — | — | — | — | — | — |
| surface | rich | 0.48 | 503/513 | — | 0.0885 | 0.3235 | 1.1935 | 0.0274 | 1 | 1 |
| adaptive | rich | 0.48 | 503/513 | — | 0.0885 | 0.3235 | 1.1935 | 0.0274 | 1 | 1 |
| surface | rich | -0.48 | 366/496 | — | 0.1101 | 0.1944 | 1.2870 | 0.0110 | 1 | 1 |
| adaptive | rich | -0.48 | 366/496 | — | 0.1101 | 0.1944 | 1.2870 | 0.0110 | 1 | 1 |

## Controls

| Condition | Accepted by | Surface refusal |
|---|---|---|
| stationary | none | weak motion |
| flat depth | none | weak depth variation |
| checkerboard bias | none | no optical pose |
| blank | none | few reciprocal tracks |
| pure rotation | none | held overlap |
| opposite motion split | parallel, free | regional optical conflict |

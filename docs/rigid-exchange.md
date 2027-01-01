# Migration Deck

Choose an unused output path. The exporter overwrites its destination. Run `node tools/export-rigid.js migration.json 8131` to generate the deck at reference tick 0.
The optional v2w-rigid/1 file accompanies WorldIR 2 and v2w-stream/1.
The compiler emits the ribbon, both aprons, two markers and a crossing ferry.
Positions use right-handed Y-up metres. Indexed local triangles for display and collision
have separate keys. In world 1.0.1 (revision 2) the display uses independent vertices for flat shading. Both meshes expand to identical ordered triangles. A pose maps local triangles into world coordinates with xyzw orientation,
world-axis spin (rad/s), initial pivot (m), velocity (m/s) and constant acceleration (m/s²).
Time is absolute since tick zero at 120 Hz, including for later revisions.

Load geometry before firstTick, replace the same logical id with a higher revision in a
disjoint interval and retire at exclusive endTick. Missing bytes are a coverage failure.
A validUntil boundary requires another certified interval or a session end.
Bounds enclose the pivot path plus all rotations. Limits apply to collision vertices.
Only a host-owned replay bound to the actual engine, content and profile can qualify the result.
The exchange is experimental and does not change any static generator or playback.

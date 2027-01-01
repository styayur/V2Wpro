# Contributing

Use Node.js 24 to match CI. Install FFmpeg and make sure `ffmpeg` is on your
`PATH`. From the repository root, install the locked dependencies and the
Chromium build used by Playwright.

```sh
npm ci
npx playwright install --with-deps chromium
```

Run the checks before submitting your change.

```sh
npm test
npm run build
npm run evaluate
node tools/licenses.js
npm audit --audit-level=high
```

For generator changes, include the seed and reference timestamp. For runtime
changes, attach the browser report. Follow the [WorldIR guide](docs/worldir.md)
for schema changes. Document the origin and redistribution rights of each new
asset. Keep provider keys out of the source tree and fixtures.

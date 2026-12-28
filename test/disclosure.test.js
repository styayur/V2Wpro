import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sourceCommit } from "../tools/source-commit.js";

test("production stamp binds the source disclosure and updated index", t => {
  const dir = mkdtempSync(join(tmpdir(), "v2w-source-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (name, content) => writeFileSync(join(dir, name), content);
  const stamp = () => spawnSync(process.execPath, ["tools/stamp-site.js", dir], {
    env: { ...process.env, REQUIRE_SITE_SOURCE: "true" }, encoding: "utf8"
  });
  const commit = sourceCommit();
  const repository = "styayur/V2Wpro";
  const source = "https://github.com/" + repository + "/tree/" + commit;
  const index = '<a href="./source-info.html">i</a>';
  const sha = text => createHash("sha256").update(text).digest("hex");
  write("index.html", index);
  assert.notEqual(stamp().status, 0);
  const info = ["", "/LICENSE", "/LICENSING.md", "/licensing.json"].map(s => '<a href="' + source + s + '"></a>').join("");
  const receipt = JSON.stringify({ repository, source, commit, indexSha256: sha(index) });
  write("source-info.json", receipt);
  write("source-info.html", info);
  const result = stamp();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "build-manifest.json"))).files, {
    "index.html": sha(index), "source-info.html": sha(info), "source-info.json": sha(receipt)
  });
  write("index.html", index + "changed");
  assert.notEqual(stamp().status, 0);
  write("index.html", index);
  write("source-info.html", info.replace("/LICENSE", "/wrong"));
  assert.notEqual(stamp().status, 0);
});

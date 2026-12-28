// Stamp the exact artifact uploaded to Pages. Hash the shipped bytes, including media.
import { createHash } from "node:crypto";
import { sourceCommit } from "./source-commit.js";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const dir = process.argv[2] || "dist";
const commit = sourceCommit();
const files = {};
function visit(relative) {
  for (const entry of readdirSync(path.join(dir, relative), {
    withFileTypes: true,
  }).sort((a, b) => a.name.localeCompare(b.name))) {
    const name = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) visit(name);
    else if (entry.isFile() && name !== "build-manifest.json")
      files[name] = createHash("sha256")
        .update(readFileSync(path.join(dir, name)))
        .digest("hex");
    else if (!entry.isFile()) throw Error("Unexpected non-file in site");
  }
}
visit("");
// The Pages action changes the entry point. Seal it with the exact same
// receipt used for the public source link, before any previews are added.
if (process.env.REQUIRE_SITE_SOURCE === "true" || files["source-info.json"] || files["source-info.html"]) {
  const read = name => readFileSync(path.join(dir, name), "utf8");
  const receipt = JSON.parse(read("source-info.json"));
  const repo = "styayur/V2Wpro";
  const source = "https://github.com/" + repo + "/tree/" + commit;
  const info = read("source-info.html");
  if (receipt.repository !== repo || receipt.commit !== commit || receipt.source !== source ||
      !files["index.html"] || receipt.indexSha256 !== files["index.html"] ||
      !read("index.html").includes('href="./source-info.html"') ||
      ![source, source + "/LICENSE", source + "/LICENSING.md", source + "/licensing.json"]
        .every(url => info.includes('href="' + url + '"')))
    throw Error("Invalid source disclosure for this site");
}
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
writeFileSync(
  path.join(dir, "build-manifest.json"),
  JSON.stringify({ version: pkg.version, commit, files }, null, 2) + "\n",
);

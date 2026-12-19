const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const manifest = require("./manifest.json");
const versions = require("./versions.json");
const dir = "dist/peptide-journal/";

test("release tag, minimum API, identity and support link match the package", () => {
  assert.equal(manifest.id, "peptide-journal");
  assert.equal(manifest.isDesktopOnly, false);
  assert.equal(manifest.author, "Nostem");
  assert.match(manifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.equal(versions[manifest.version], manifest.minAppVersion);
  if (process.env.RELEASE_TAG)
    assert.equal(process.env.RELEASE_TAG, manifest.version);
  assert.equal(manifest.fundingUrl, "https://ko-fi.com/nostem");
  assert.equal(
    fs.readFileSync(".github/FUNDING.yml", "utf8").trim(),
    "ko_fi: nostem",
  );
  assert.ok(fs.existsSync(`releases/${manifest.version}.md`));
});

test("release contains only mobile runtime assets, not personal records or tests", () => {
  assert.deepEqual(fs.readdirSync(dir).sort(), [
    "main.js",
    "manifest.json",
    "styles.css",
  ]);
  for (const file of ["styles.css", "manifest.json"])
    assert.deepEqual(fs.readFileSync(dir + file), fs.readFileSync(file));
  const code = fs.readFileSync(dir + "main.js", "utf8");
  assert.deepEqual(
    Array.from(code.matchAll(/require\(["']([^"']+)["']\)/g), (m) => m[1]),
    ["obsidian"],
  );
  assert.doesNotMatch(
    code,
    /\b(fetch|requestUrl|eval)\s*\(|XMLHttpRequest|localStorage|\/Users\/|Fixture A|Sample A|pj_kind: "/,
  );
  assert.doesNotMatch(
    fs.readFileSync(dir + "styles.css", "utf8"),
    /@import\b|url\(/i,
  );
});

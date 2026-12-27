import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
const path = "reference/rhwp";
const source = "https://github.com/edwardkim/rhwp.git";
const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const sub = (...args) => git("-C", path, ...args);
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
assert.match(baselineCommit, /^[0-9a-f]{40}$/);
assert.equal(git("rev-parse", `HEAD:${path}`), baselineCommit);
assert.equal(
  git("config", "-f", ".gitmodules", "--get", `submodule.${path}.url`),
  source,
);
if (!existsSync(`${path}/.git`)) {
  if (existsSync(path))
    assert.equal(readdirSync(path).length, 0, "Non-empty reference directory");
  git("submodule", "init", "--", path);
  git("init", "--quiet", path);
  sub("remote", "add", "origin", source);
  sub("remote", "add", "fork", "https://github.com/turbobit/rhwp.git");
  sub("config", "remote.origin.promisor", "true");
  sub("config", "remote.origin.partialclonefilter", "blob:none");
  sub(
    "fetch",
    "--no-tags",
    "--filter=blob:none",
    "--depth=1",
    "origin",
    baselineCommit,
  );
  sub(
    "sparse-checkout",
    "set",
    "--no-cone",
    "/*",
    "!/*/",
    "/src/",
    "/template/",
    "/saved/blank2010.hwp",
    "/.github/",
    "/typescript/",
  );
  sub("-c", "core.longpaths=true", "checkout", "--detach", baselineCommit);
  for (const patterns of [
    ["/vendor/", "/crates/", "/assets/", "/packaging/"],
    ["/**/*.rs"],
    ["/**/*.ts", "/**/*.tsx"],
  ]) {
    sub(
      "-c",
      "core.longpaths=true",
      "sparse-checkout",
      "add",
      ...patterns,
      "!/mydocs/",
    );
  }
  git("submodule", "absorbgitdirs", "--", path);
}
assert.equal(
  sub("rev-parse", "HEAD"),
  baselineCommit,
  "Existing reference differs. Inspect before switching.",
);
assert.equal(sub("status", "--porcelain", "--untracked-files=no"), "");
for (const file of [
  "src/parser/header.rs",
  "saved/blank2010.hwp",
  "template/empty.hwp",
  "Cargo.toml",
])
  assert.ok(existsSync(`${path}/${file}`), file);
console.log("Reference ready", baselineCommit);

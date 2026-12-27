import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { font } from "../../tests/fixtures/sfnt.mjs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { textPagesFixture } from "../../tests/fixtures/text-pages.mjs";

const core = resolve("packages/core");
const published = process.argv.includes("--published");
const dir = mkdtempSync(join(tmpdir(), "tshwp-consumer-"));
function npm(args, cwd) {
  const win = process.platform === "win32";
  return execFileSync(
    win ? "cmd.exe" : "npm",
    win ? ["/d", "/c", "npm.cmd", ...args] : args,
    {
      cwd,
      encoding: "utf8",
      env: { ...process.env, npm_config_pack_destination: dir },
      windowsHide: true,
    },
  );
}
try {
  const [pkg] = JSON.parse(npm(["pack", "--json", "--ignore-scripts"], core));
  assert.equal(pkg.name, "@tshwp/core");
  const paths = new Set(pkg.files.map((f) => f.path));
  for (const file of [
    "LICENSE",
    "README.md",
    "dist/index.d.ts",
    "dist/index.js",
    "FFLATE-LICENSE.txt",
    "NOBLE-HASHES-LICENSE.txt",
    "SAXES-LICENSE.txt",
    "XMLCHARS-LICENSE.txt",
  ])
    assert.ok(paths.has(file), file);
  for (const path of paths)
    assert.match(
      path,
      /^(?:dist\/.+\.(?:js|d\.ts)|package\.json|README\.md|LICENSE|[A-Z-]+-LICENSE\.txt)$/,
    );
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: {
        "@tshwp/core": published ? pkg.version : "file:./" + pkg.filename,
      },
    }),
  );
  npm(
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      ...(published
        ? [
            "--prefer-online",
            "--registry=https://registry.npmjs.org/",
            "--cache=./npm-cache",
            "--package-lock=true",
          ]
        : ["--prefer-offline"]),
    ],
    dir,
  );
  if (published) {
    const lock = JSON.parse(
      readFileSync(join(dir, "package-lock.json"), "utf8"),
    );
    const release = lock.packages["node_modules/@tshwp/core"];
    assert.equal(release.version, pkg.version);
    assert.equal(
      new URL(release.resolved).origin,
      "https://registry.npmjs.org",
    );
    assert.equal(
      release.integrity,
      pkg.integrity,
      "Registry tarball differs from local pack",
    );
    console.log(release.resolved, release.integrity);
  }
  const installed = join(dir, "node_modules/@tshwp/core");
  assert.deepEqual(
    readFileSync(join(installed, "LICENSE")),
    readFileSync("LICENSE"),
  );
  const example = readFileSync(join(installed, "README.md"), "utf8")
    .split(/```ts\r?\n/)[1]
    ?.split("```")[0];
  assert.ok(example);
  writeFileSync(join(dir, "example.ts"), example);
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--strict",
      "--module",
      "NodeNext",
      "--target",
      "ES2022",
      "--ignoreConfig",
      "example.ts",
    ],
    { cwd: dir, stdio: "inherit" },
  );
  writeFileSync(join(dir, "input.hwpx"), textPagesFixture());
  const files = unzipSync(textPagesFixture());
  const section = "Contents/section0.xml";
  files[section] = strToU8(
    strFromU8(files[section]).replace(/<t>[^<]+<\/t>/g, "<t>A</t>"),
  );
  writeFileSync(join(dir, "latin.hwpx"), zipSync(files));
  writeFileSync(join(dir, "font.ttf"), font(4));
  writeFileSync(
    join(dir, "check.mjs"),
    `import { firstParagraph, firstTextPage } from "./example.js";
 import {readFileSync} from "node:fs";
 import assert from "node:assert/strict";
 assert.equal(firstParagraph(readFileSync("input.hwpx")), "한글 A1");
 const result=firstTextPage(readFileSync("latin.hwpx"),"Latin",readFileSync("font.ttf"));
 assert.equal(result.count,2);
 assert.equal(result.svg.split(">A</text>").length,3);`,
  );
  execFileSync(process.execPath, ["check.mjs"], { cwd: dir, stdio: "inherit" });
  if (process.argv.includes("--keep")) {
    const output = resolve("artifacts/npm");
    mkdirSync(output, { recursive: true });
    assert.equal(pkg.filename, "tshwp-core-" + pkg.version + ".tgz");
    copyFileSync(join(dir, pkg.filename), join(output, pkg.filename));
    console.log(pkg.filename, pkg.integrity);
  }
  console.log({
    id: pkg.id,
    files: paths.size,
    bytes: pkg.size,
    unpackedBytes: pkg.unpackedSize,
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

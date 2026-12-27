import { emptyCellFixture } from "../../tests/fixtures/empty-cell.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const { baselineCommit } = JSON.parse(
  readFileSync("docs/upstream.json", "utf8"),
);
const root = "reference/rhwp";
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
assert.equal(git("rev-parse", "HEAD"), baselineCommit);
assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
const files = git("ls-files", "-z", "template/*.hwp")
  .split("\0")
  .filter(Boolean)
  .map((name) => `${root}/${name}`);
const samples = [
  "blank_hwpx",
  "basic-table-01",
  "business_overview",
  "expense_report",
  "eq-002",
  "exam-kor-1p",
];
const manifest = [];
mkdirSync("artifacts/hwpx", { recursive: true });
for (const path of [
  ...samples.map((name) => `samples/hwpx/${name}.hwpx`),
  "samples/issue7190/3011411_tac_picture_second_line.hwpx",
  "samples/issue7190/36473713_leading_control_lines.hwpx",
  "samples/issue5595_rotated_picture_topbottom.hwpx",
  "samples/issue10074/10074-2col-same.hwpx",
  "samples/issue10074/10074-2col-split.hwpx",
  "samples/issue7282/wide_paper_table_two_columns.hwp",
  "samples/cellzone-merged-end-fill.hwpx",
  "samples/issue6619_cellzone_border.hwpx",
  "samples/issue10191/nested-merged-clean.hwpx",
  "samples/issue-10379/nested-rowspan-restart.hwp",
  "samples/issue10723/merge-corner-borders.hwp",
  "samples/issue10723/merge-corner-borders.hwpx",
  "samples/issue8160/tab-leader-independent-saved-2024.hwp",
  "samples/issue8160/tab-leader-independent.hwpx",
]) {
  const bytes = execFileSync("git", ["-C", root, "show", `HEAD:${path}`], {
    maxBuffer: 16 * 1024 * 1024,
  });
  const local = `artifacts/hwpx/${path.split("/").at(-1)}`;
  writeFileSync(local, bytes);
  files.push(local);
  manifest.push({
    path,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}
const fixturePath = "artifacts/hwpx/empty-cell.hwpx";
const fixture = emptyCellFixture();
writeFileSync(fixturePath, fixture);
files.push(fixturePath);
manifest.push({
  path: "tests/fixtures/empty-cell.mjs",
  sha256: createHash("sha256").update(fixture).digest("hex"),
});
const golden = "tests/golden/hwpx.json";
export function verifyManifest(write = false) {
  if (write)
    writeFileSync(
      golden,
      `${JSON.stringify({ baselineCommit, manifest }, null, 2)}\n`,
    );
  else
    assert.deepEqual(
      { baselineCommit, manifest },
      JSON.parse(readFileSync(golden, "utf8")),
    );
}
export { files, baselineCommit };

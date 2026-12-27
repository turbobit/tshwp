import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readHwpText } from "../../packages/core/dist/index.js";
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
const rows = execFileSync(
  "cargo",
  [
    "run",
    "--locked",
    "--quiet",
    "--manifest-path",
    "scripts/verification/native/Cargo.toml",
    "--",
    "--text",
    ...files,
  ],
  {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  },
)
  .trimEnd()
  .split("\n");
assert.equal(rows.length, files.length);
let paragraphs = 0,
  lines = 0,
  scalars = 0;
for (const [i, file] of files.entries()) {
  const sections = readHwpText(readFileSync(file)).sections;
  const expected = JSON.parse(rows[i]);
  assert.equal(sections.length, expected.length, file);
  for (const [k, s] of sections.entries()) {
    assert.equal(s.paragraphs.length, expected[k].length, file);
    for (const [n, p] of s.paragraphs.entries()) {
      const projection = [
        p.text,
        p.charOffsets,
        p.styleId,
        p.paraShapeId,
        p.breakFlags,
        p.charShapes.map((c) => [c.startPos, c.charShapeId]),
        p.lines.map((l) => [
          l.textStart,
          l.verticalPos,
          l.lineHeight,
          l.textHeight,
          l.baselineDistance,
          l.lineSpacing,
          l.columnStart,
          l.segmentWidth,
          l.tag,
        ]),
      ];
      assert.deepEqual(
        projection,
        expected[k][n],
        `${file} section ${k} paragraph ${n}`,
      );
      paragraphs++;
      lines += p.lines.length;
      scalars += p.charOffsets.length;
    }
  }
}
console.log({ documents: files.length, paragraphs, lines, scalars });

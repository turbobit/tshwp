import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { TableGrid, readDocumentText } from "../../packages/core/dist/index.js";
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
  "samples/issue10191/nested-merged-clean.hwpx",
  "samples/issue-10379/nested-rowspan-restart.hwp",
  "samples/issue10723/merge-corner-borders.hwp",
  "samples/issue10723/merge-corner-borders.hwpx",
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
let slots = 0,
  tableCount = 0,
  cells = 0,
  merged = 0,
  nested = 0;
function tables(p, depth = 0) {
  return (p.tables ?? []).map((t) => {
    tableCount++;
    const grid = new TableGrid(t);
    const owners = [];
    for (let i = 0; i < t.rowCount; i++)
      for (let j = 0; j < t.colCount; j++)
        owners.push(grid.cellIndexAt(i, j) ?? null);
    slots += owners.length;
    if (depth) nested++;
    return [
      t.rowCount,
      t.colCount,
      t.cellSpacing,
      t.repeatHeader,
      owners,
      t.cells.map((c) => {
        cells++;
        if (c.rowSpan > 1 || c.colSpan > 1) merged++;
        return [
          c.row,
          c.col,
          c.rowSpan,
          c.colSpan,
          c.width,
          c.height,
          c.borderFillId,
          c.isHeader,
          c.paragraphs.map((p) => [p.text, tables(p, depth + 1)]),
        ];
      }),
    ];
  });
}
let paragraphs = 0,
  lines = 0,
  scalars = 0;
for (const [i, file] of files.entries()) {
  const sections = readDocumentText(readFileSync(file)).sections;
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
        tables(p),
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
console.log({
  documents: files.length,
  paragraphs,
  lines,
  scalars,
  tableCount,
  slots,
  cells,
  merged,
  nested,
});
const golden = "tests/golden/hwpx.json";
if (process.argv.includes("--write"))
  writeFileSync(
    golden,
    `${JSON.stringify({ baselineCommit, manifest }, null, 2)}\n`,
  );
else
  assert.deepEqual(
    { baselineCommit, manifest },
    JSON.parse(readFileSync(golden, "utf8")),
  );

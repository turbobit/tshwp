import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { styledFixture } from "../../tests/fixtures/styled.mjs";
import {
  readDocumentText,
  splitParagraph,
  mergeParagraphs,
  replaceParagraphText,
  ParagraphEditor,
} from "../../packages/core/dist/index.js";
import { zipSync, unzipSync, strToU8 } from "fflate";
const input = styledFixture();
const tabbed = zipSync(
  {
    ...unzipSync(input),
    "Contents/section0.xml": strToU8(
      '<sec><p><run charPrIDRef="0"><t>가<tab width="900"/>💡</t></run><run charPrIDRef="1"><t>AB<tab width="1000"/>끝</t></run><linesegarray><lineseg textpos="0" vertsize="1000"/><lineseg textpos="11" vertsize="1000"/></linesegarray></p></sec>',
    ),
  },
  { mtime: new Date(2020, 0, 1) },
);
for (const bytes of [input, tabbed]) {
  mkdirSync("artifacts", { recursive: true });
  writeFileSync("artifacts/edit.hwpx", bytes);
  const source = readDocumentText(bytes).sections[0].paragraphs[0];
  const splits = execFileSync(
    "cargo",
    [
      "run",
      "--quiet",
      "--locked",
      "--manifest-path",
      "scripts/verification/native/Cargo.toml",
      "--",
      "--split",
      "artifacts/edit.hwpx",
    ],
    { encoding: "utf8" },
  )
    .trim()
    .split(/\r?\n/);
  const project = (p) => [
    p.text,
    p.charOffsets,
    p.styleId,
    p.paraShapeId,
    p.breakFlags,
    p.charShapes.map((s) => [s.startPos, s.charShapeId]),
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
    p.charCount,
    p.tabExtended ?? [],
  ];
  assert.equal(splits.length, source.charOffsets.length + 1);
  for (const [at, row] of splits.entries()) {
    const [a, b] = splitParagraph(source, at);
    const { paragraph, caret } = mergeParagraphs(a, b);
    assert.deepEqual(
      [project(a), project(b), project(paragraph), caret],
      JSON.parse(row),
      "split " + at,
    );
  }
  console.log({ splits: splits.length });
  const cases = [];
  for (let at = 0; at <= source.charOffsets.length; at++)
    for (const n of [0, 1, 2, 4, 10])
      for (const str of ["", "한", "💡", "A\tB", "\u001e\u001f", "옛ᄒᆞᆫ글"])
        cases.push([at, n, str]);
  const expected = JSON.parse(
    execFileSync(
      "cargo",
      [
        "run",
        "--quiet",
        "--locked",
        "--manifest-path",
        "scripts/verification/native/Cargo.toml",
        "--",
        "--edits",
        "artifacts/edit.hwpx",
      ],
      { input: JSON.stringify(cases) },
    ),
  );
  assert.equal(expected.length, cases.length);
  for (const [i, args] of cases.entries()) {
    const {
      paragraph: p,
      insertedAt,
      deleted,
    } = replaceParagraphText(source, ...args);
    const editor = new ParagraphEditor(source);
    editor.select(
      args[0],
      Math.min(source.charOffsets.length, args[0] + args[1]),
    );
    editor.replaceSelection(args[2]);
    assert.deepEqual(editor.snapshot(), p);
    if (editor.canUndo) {
      editor.undo();
      assert.deepEqual(editor.snapshot(), source);
      editor.redo();
      assert.deepEqual(editor.snapshot(), p);
    }
    assert.deepEqual(
      [
        p.text,
        p.charOffsets,
        p.charShapes.map((s) => [s.startPos, s.charShapeId]),
        p.charCount,
        p.lines.map((l) => l.textStart),
        p.tabExtended ?? [],
        insertedAt,
        deleted,
      ],
      expected[i],
      JSON.stringify(args),
    );
  }
  console.log({ edits: cases.length });
}

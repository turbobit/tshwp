import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  createTextHwpx,
  ParagraphRangeEditor,
  readDocumentText,
} from "../../packages/core/dist/index.js";
const folder = "artifacts/save/";
mkdirSync(folder, { recursive: true });
import { styledFixture } from "../../tests/fixtures/styled.mjs";
const p = readDocumentText(styledFixture()).sections[0].paragraphs[0];
const editor = new ParagraphRangeEditor([p, p, p]);
editor.select({ paragraph: 2, offset: 2 }, { paragraph: 0, offset: 1 });
editor.replaceSelection(["문", "단\n둘", "😀"]);
editor.undo();
editor.redo();
const edited = editor.snapshot().map((row) => row.text);
assert.deepEqual(edited, ["가문", "단\n둘", "😀ABCD끝"]);
const inputs = [
  [""],
  ["한글 A1 💡"],
  ["  공백  ", "", "a\tb\t끝", "& <hp:t> \n둘째 줄", "  "],
  ["자모 각", " 고정 공백", "마지막", ""],
  edited,
  Array.from({ length: 100 }, (_, i) => "문단 " + i + " 연속 입력"),
];
import { previews } from "../../apps/studio-web/tests/preview.mjs";
const pngs = await previews(inputs);
for (const [i, rows] of inputs.entries()) {
  const file = folder + i + ".hwpx";
  const bytes = createTextHwpx(rows, pngs[i]);
  writeFileSync(file, bytes);
  const expected = JSON.parse(
    execFileSync(
      "cargo",
      [
        "run",
        "--locked",
        "--quiet",
        "--manifest-path",
        "scripts/verification/native/Cargo.toml",
        "--",
        "--roundtrip",
        file,
      ],
      { maxBuffer: 16 * 1024 * 1024 },
    ),
  );
  const model = readDocumentText(bytes);
  assert.equal(model.sections.length, 1);
  assert.deepEqual(
    model.sections[0].paragraphs.map((p) => [
      p.text,
      p.charOffsets,
      p.charCount,
      p.tabExtended ?? [],
    ]),
    expected.paragraphs,
    file,
  );
  assert.deepEqual(
    expected.paragraphs.map((p) => p[0]),
    rows,
  );
  assert.ok(expected.pages > 0);
  const reopened = readDocumentText(readFileSync(file + ".rust.hwpx"));
  assert.deepEqual(
    reopened.sections.flatMap((s) => s.paragraphs.map((p) => p.text)),
    rows,
    file + " resaved",
  );
  console.log({ file, paragraphs: rows.length, pages: expected.pages });
}

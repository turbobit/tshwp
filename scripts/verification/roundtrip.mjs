import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  createTextHwpx,
  replaceHwpxParagraphs,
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
const before = ["원본 1", "보존", "원본 3"];
const after = ["수정 & <가>\t글", "보존", "둘째\n줄 😀"];
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
const mixed = ["왼쪽 수정한\t단어"];
function mixedCopy(png) {
  const original = "왼쪽 기존 단어";
  const files = unzipSync(createTextHwpx([original], png));
  const header = "Contents/header.xml";
  files[header] = strToU8(
    strFromU8(files[header])
      .replace(
        '<hh:charProperties itemCnt="1">',
        '<hh:charProperties itemCnt="2">',
      )
      .replace(
        /<hh:charPr id="0".*?<\/hh:charPr>/,
        (style) =>
          style +
          style
            .replace('id="0"', 'id="1"')
            .replace('height="1200"', 'height="1600"'),
      ),
  );
  const path = "Contents/section0.xml";
  files[path] = strToU8(
    strFromU8(files[path]).replace(
      original,
      '왼쪽 </hp:t></hp:run><hp:run charPrIDRef="1"><hp:t>기존<hp:tab width="1730" type="2" leader="4"/>단어',
    ),
  );
  return replaceHwpxParagraphs(
    zipSync(
      { ...files, mimetype: [files.mimetype, { level: 0 }] },
      { mtime: new Date(2020, 0, 1) },
    ),
    [{ section: 0, paragraph: 0, before: "왼쪽 기존\t단어", after: mixed[0] }],
    png,
  );
}
inputs.push(after, mixed);
const pngs = await previews([...inputs, before]);
for (const [i, rows] of inputs.entries()) {
  const file = folder + i + ".hwpx";
  const bytes =
    rows === mixed
      ? mixedCopy(pngs[i])
      : rows === after
        ? replaceHwpxParagraphs(
            createTextHwpx(before, pngs.at(-1)),
            [0, 2].map((paragraph) => ({
              section: 0,
              paragraph,
              before: before[paragraph],
              after: after[paragraph],
            })),
            pngs[i],
          )
        : createTextHwpx(rows, pngs[i]);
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
  if (rows === mixed) {
    assert.equal(model.sections[0].paragraphs[0].tabExtended[0][0], 1730);
    for (const doc of [
      model,
      readDocumentText(readFileSync(file + ".rust.hwpx")),
    ]) {
      const runs = doc.sections[0].paragraphs[0].charShapes;
      assert.deepEqual(
        runs.map((run) => doc.metadata.charShapes[run.charShapeId].baseSize),
        [1200, 1600],
      );
    }
  }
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

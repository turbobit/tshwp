import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import {
  createTextHwpx,
  readDocumentText,
} from "../../packages/core/dist/index.js";
test("new HWPX stores the first mimetype entry and reopens with Unicode paragraphs intact", () => {
  const rows = ["  한글 A💡", "", '<hp:t> & "문자" \t끝\n두 줄', " "];
  const png = readFileSync("tests/fixtures/text-preview.png");
  const data = createTextHwpx(rows, png);
  assert.deepEqual(data, createTextHwpx(rows, png));
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  assert.equal(view.getUint16(8, true), 0);
  assert.equal(view.getUint16(28, true), 0);
  assert.equal(strFromU8(data.subarray(30, 38)), "mimetype");
  const zip = unzipSync(data);
  assert.deepEqual(Buffer.from(zip["Preview/PrvImage.png"]), png);
  assert.equal(strFromU8(zip.mimetype), "application/hwp+zip");
  assert.equal(strFromU8(zip["Preview/PrvText.txt"]), rows.join("\r\n"));
  const d = readDocumentText(data);
  assert.deepEqual(
    d.sections[0].paragraphs.map((p) => p.text),
    rows,
  );
  assert.equal(d.sections[0].pageDef.landscape, false);
  assert.equal(d.metadata.charShapes[0].baseSize, 1200);
});
test("invalid XML text cannot be saved silently", () => {
  const preview = readFileSync("tests/fixtures/blank-preview.png");
  assert.throws(() => createTextHwpx([], new Uint8Array()), /PNG/);
  for (const t of ["\r", "\0", "\ud800", "\uffff"])
    assert.throws(() => createTextHwpx([t], preview), RangeError);
  assert.equal(
    readDocumentText(createTextHwpx([], preview)).sections[0].paragraphs[0]
      .text,
    "",
  );
});

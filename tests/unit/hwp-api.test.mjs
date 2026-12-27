import { test } from "node:test";
import assert from "node:assert/strict";
import { HwpDocument } from "../../packages/core/dist/index.js";
import { zipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "../fixtures/empty-cell.mjs";
test("document queries count only body paragraphs, release state and reject invalid input", () => {
  const bytes = emptyCellFixture();
  const doc = new HwpDocument(bytes);
  bytes.fill(0);
  assert.equal(doc.getSectionCount(), 1);
  assert.equal(doc.getSourceFormat(), "hwpx");
  assert.equal(doc.getParagraphCount(0), 2);
  assert.equal(doc.getParagraphLength(0, 0), 2);
  assert.equal(doc.getTextRange(0, 0, 0, 100), "제목");
  assert.equal(doc.getTextRange(0, 1, 0, 1), "");
  assert.equal(JSON.parse(doc.getPageDef(0)).binding, 0);
  assert.deepEqual(JSON.parse(doc.getStyleList()), []);
  assert.throws(() => doc.getParagraphLength(0, 2), /문단 인덱스 2/);
  assert.throws(() => doc.getPageDef(1), /구역 1/);
  assert.throws(() => doc.getTextRange(0, 1, 1, 1), /char_offset/);
  assert.throws(() => doc.getTextRange(0, 0, 0, -1), RangeError);
  doc.free();
  doc.free();
  assert.throws(() => doc.getSectionCount(), /닫힌/);
  assert.throws(() => new HwpDocument(bytes), /Unsupported/);
});
test("range queries use scalar offsets, including supplementary text and combining marks", () => {
  const doc = new HwpDocument(
    zipSync({
      "Contents/content.hpf": strToU8("<package/>"),
      "Contents/header.xml": strToU8('<head><style name="가&amp;나"/></head>'),
      "Contents/section0.xml": strToU8(
        "<sec><p><run><t>💡가e\u0301🚀</t></run></p></sec>",
      ),
    }),
  );
  assert.equal(doc.getParagraphLength(0, 0), 5);
  assert.equal(doc.getTextRange(0, 0, 0, 1), "💡");
  assert.equal(doc.getTextRange(0, 0, 1, 3), "가e\u0301");
  assert.equal(doc.getTextRange(0, 0, 4, 0xffffffff), "🚀");
  assert.equal(doc.getTextRange(0, 0, 5, 1), "");
  assert.equal(JSON.parse(doc.getStyleList())[0].name, "가&나");
});

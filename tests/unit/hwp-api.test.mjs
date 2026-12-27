import { test } from "node:test";
import assert from "node:assert/strict";
import { HwpDocument } from "../../packages/core/dist/index.js";
import { zipSync, strToU8, unzipSync, strFromU8 } from "fflate";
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

import { readFontMetrics } from "../../packages/core/dist/index.js";
import { textPagesFixture } from "../fixtures/text-pages.mjs";
import { font } from "../fixtures/sfnt.mjs";

function latinPages() {
  const files = unzipSync(textPagesFixture());
  const path = "Contents/section0.xml";
  files[path] = strToU8(
    strFromU8(files[path]).replace(/<t>[^<]+<\/t>/g, "<t>A</t>"),
  );
  return zipSync(files);
}
const latinFace = { family: "Latin", metrics: readFontMetrics(font(4)) };
test("Document text projection composes once, validates indices and releases pages", () => {
  const input = latinPages();
  const readOnly = new HwpDocument(input);
  assert.throws(() => readOnly.pageCount(), /TextPageOptions/);
  assert.equal(readOnly.getParagraphCount(0), 4);
  assert.throws(
    () => new HwpDocument(input, { layout: "auto", faces: () => [latinFace] }),
    TypeError,
  );
  for (const layout of ["stored", "reflow"]) {
    let calls = 0;
    const doc = new HwpDocument(input, {
      layout,
      faces: () => {
        calls++;
        return [latinFace];
      },
    });
    assert.equal(calls, 0);
    assert.throws(() => doc.renderPageSvg(-1), RangeError);
    assert.equal(calls, 0);
    assert.equal(doc.pageCount(), 2);
    const total = calls;
    assert.ok(total > 0);
    for (const i of [1, 0, 1])
      assert.equal(doc.renderPageSvg(i).match(/>A<\/text>/g).length, 2);
    assert.equal(calls, total);
    assert.throws(() => doc.renderPageSvg(2), RangeError);
    doc.free();
    doc.free();
    assert.throws(() => doc.pageCount(), /닫힌/);
    assert.throws(() => doc.renderPageSvg(0), /닫힌/);
  }
});
test("Font callback failure never commits partial or closed document layout", () => {
  const input = latinPages();
  let recurse = true;
  const doc = new HwpDocument(input, {
    layout: "stored",
    faces: () => {
      if (recurse) doc.pageCount();
      return [latinFace];
    },
  });
  assert.throws(() => doc.pageCount(), /Recursive/);
  recurse = false;
  assert.equal(doc.pageCount(), 2);
  const closing = new HwpDocument(input, {
    layout: "stored",
    faces: () => {
      closing.free();
      return [latinFace];
    },
  });
  assert.throws(() => closing.pageCount(), /닫힌/);
  assert.throws(() => closing.pageCount(), /닫힌/);
  const composite = new HwpDocument(emptyCellFixture(), {
    layout: "stored",
    faces: () => [latinFace],
  });
  assert.throws(() => composite.pageCount(), /Composite|reflow/);
});

test("Empty documents ignore section and column definitions but count whitespace and controls", () => {
  const files = unzipSync(emptyCellFixture());
  const key = "Contents/section0.xml";
  function check(run, expected) {
    const doc = new HwpDocument(
      zipSync({
        ...files,
        [key]: strToU8("<sec><p><run>" + run + "</run></p></sec>"),
      }),
    );
    assert.equal(doc.isEmptyDocument(), expected);
    doc.free();
    assert.throws(() => doc.isEmptyDocument(), /닫힌/);
  }
  check("", true);
  check('<secPr/><ctrl><colPr colCount="1"/></ctrl><t/>', true);
  check("<t> </t>", false);
  check("<t>💡</t>", false);
  check("<pic></pic>", false);
  check("<pic/>", true);
  check("<compose/>", true);
  check("<unknownObj/>", false);
  check("<ctrl><fieldEnd/></ctrl>", true);
  check("<ctrl><bookmark name='a'/></ctrl>", false);
  check("<equation></equation>", false);
  check("<equation/>", true);
});

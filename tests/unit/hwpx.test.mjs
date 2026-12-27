import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import {
  readDocumentText,
  effectivePadding,
  readHwpxText,
  paragraphsInOrder,
} from "../../packages/core/dist/index.js";
const paragraph = (content) => `<p><run charPrIDRef="2">${content}</run></p>`;
const section = (content) =>
  strToU8(`<s:sec xmlns:s="urn:test">${paragraph(content)}</s:sec>`);
const archive = (content, level = 6) =>
  zipSync(
    {
      "Contents/content.hpf": strToU8(
        '<package><item id="a" href="Contents/section0.xml"/><item id="b" href="Contents/section1.xml"/><itemref idref="b"/><itemref idref="a"/></package>',
      ),
      "Contents/header.xml": strToU8('<head secCnt="2"/>'),
      "Contents/section0.xml": section("<t>끝</t>"),
      "Contents/section1.xml": content,
    },
    { level },
  );
test("manifest order, local names, scalar and slot offsets", () => {
  for (const level of [0, 6]) {
    const doc = readDocumentText(
      archive(section("<ctrl><autoNum/></ctrl><t>가&amp;😀<tab/>Z</t>"), level),
    );
    assert.equal(doc.format, "hwpx");
    const p = doc.sections[0].paragraphs[0];
    assert.equal(p.text, " 가&😀\tZ");
    assert.deepEqual(p.charOffsets, [0, 8, 9, 10, 12, 20]);
    assert.equal(doc.sections[1].paragraphs[0].text, "끝");
  }
});
test("child runs do not overwrite parent offsets", () => {
  const doc = readHwpxText(
    archive(section(`<t>A</t><tbl>${paragraph("<t>셀</t>")}</tbl><t>B</t>`)),
  );
  const rows = [...paragraphsInOrder(doc.sections[0])];
  assert.deepEqual(
    rows.map((p) => p.text),
    ["AB", "셀"],
  );
  assert.deepEqual(rows[0].charOffsets, [0, 9]);
});
test("non-HWPX ZIP, invalid XML, DTD and damaged CRC are rejected", () => {
  assert.throws(
    () => readDocumentText(zipSync({ "word/document.xml": strToU8("<a/>") })),
    /missing HWPX/,
  );
  assert.throws(() => readHwpxText(archive(strToU8("<sec>"))));
  assert.throws(
    () => readHwpxText(archive(strToU8("<!DOCTYPE sec><sec/>"))),
    /DTD/,
  );
  const bytes = archive(section("<t>test</t>"), 0);
  const i = Buffer.from(bytes).indexOf("test");
  assert.ok(i > 0);
  bytes[i] ^= 1;
  assert.throws(() => readHwpxText(bytes), /CRC/);
});
test("merged cell references each child once and ignores excess declared rows (#10093)", () => {
  const input = section(
    `<tbl rowCnt="60000" colCnt="2"><tr><tc header="1"><subList>${paragraph("<t>글</t>")}</subList><cellAddr rowAddr="0" colAddr="0"/><cellSpan rowSpan="2" colSpan="2"/><cellSz width="320" height="99"/></tc></tr></tbl>`,
  );
  const p = readHwpxText(archive(input)).sections[0].paragraphs[0];
  const t = p.tables[0],
    c = t.cells[0];
  assert.deepEqual(
    [
      t.rowCount,
      t.colCount,
      c.width,
      c.height,
      c.rowSpan,
      c.colSpan,
      c.isHeader,
    ],
    [2, 2, 320, 99, 2, 2, true],
  );
  assert.equal(c.paragraphs[0], p.children[0]);
  assert.equal(c.paragraphs[0].text, "글");
});
test("self-closing run retains its boundary after section properties", () => {
  const input = strToU8(
    '<sec><p><run charPrIDRef="1"><secPr/></run><run charPrIDRef="1"/></p></sec>',
  );
  assert.deepEqual(
    readHwpxText(archive(input)).sections[0].paragraphs[0].charShapes.map(
      (x) => x.startPos,
    ),
    [0, 8],
  );
});
test("table margins, row normalization and border zones follow shifted addresses", () => {
  const input = section(
    `<tbl rowCnt="4" colCnt="2" pageBreak="CELL"><inMargin left="20" top="50" bottom="10"/><outMargin right="-1"/><cellzoneList><cellzone startRowAddr="3" endRowAddr="3" startColAddr="0" endColAddr="1" borderFillIDRef="8"/></cellzoneList><tr><tc hasMargin="1"><cellAddr rowAddr="3"/><cellSpan colSpan="2"/><cellMargin left="0" right="9" top="-1" bottom="30"/></tc></tr></tbl>`,
  );
  const t = readHwpxText(archive(input)).sections[0].paragraphs[0].tables[0];
  assert.deepEqual(
    [t.rowCount, t.cells[0].row, t.outerMargin.right, t.pageBreak],
    [1, 0, -1, "RowBreak"],
  );
  assert.deepEqual(t.zones, [
    { startRow: 0, endRow: 0, startCol: 0, endCol: 1, borderFillId: 8 },
  ]);
  assert.deepEqual(effectivePadding(t.cells[0], t.padding), {
    left: 0,
    right: 9,
    top: 50,
    bottom: 30,
  });
  assert.deepEqual(
    effectivePadding({ ...t.cells[0], applyInnerMargin: false }, t.padding),
    t.padding,
  );
});
test("HWPX named styles preserve order, form locking and language defaults (#2839)", () => {
  const bytes = zipSync({
    "Contents/content.hpf": strToU8("<package/>"),
    "Contents/header.xml": strToU8(
      '<head><styles><style name="기본 &amp; 양식" type="CHARACTER" langID="-1" nextStyleIDRef="7" lockForm="1"/><style langID="32768" nextStyleIDRef="256"/></styles></head>',
    ),
    "Contents/section0.xml": section("<t>A</t>"),
  });
  const [a, b] = readDocumentText(bytes).metadata.styles;
  assert.deepEqual(
    [a.localName, a.styleType, a.langId, a.nextStyleId, a.lockForm],
    ["기본 & 양식", 1, -1, 7, true],
  );
  assert.deepEqual([b.langId, b.nextStyleId, b.lockForm], [1042, 0, false]);
});
test("HWPX character shapes use explicit ids, signed spacing and AABBGGRR color", () => {
  const bytes = zipSync({
    "Contents/content.hpf": strToU8("<package/>"),
    "Contents/header.xml": strToU8(
      '<head><charProperties><charPr id="2" height="1200" textColor="#80112233"><spacing hangul="-4"/><fontRef latin="12"/><bold/><underline type="CENTER" shape="DOUBLE_WAVE"/><strikeout shape="3D"/><shadow type="CONTINUOUS" offsetY="-10"/></charPr><charPr id="0" height="900"><italic/></charPr></charProperties></head>',
    ),
    "Contents/section0.xml": section("<t>A</t>"),
  });
  const [a, b, c] = readDocumentText(bytes).metadata.charShapes;
  assert.deepEqual(
    [
      a.italic,
      b.relativeSizes[0],
      b.shadeColor,
      c.baseSize,
      c.textColor,
      c.spacings[0],
      c.fontIds[1],
      c.bold,
    ],
    [true, 100, 0xffffffff, 1200, 0x80332211, -4, 12, true],
  );
  assert.deepEqual(
    [
      c.underlineType,
      c.underlineShape,
      c.strikethrough,
      c.shadowType,
      c.shadowOffsetY,
    ],
    ["Center", 12, false, 2, -10],
  );
});
test("package version selects physical paragraph units and fallback retains odd line spacing", () => {
  for (const version of ["1.3", "1.4", "1.10"]) {
    const bytes = zipSync({
      "Contents/content.hpf": strToU8("<package/>"),
      "version.xml": strToU8(`<version xmlVersion="${version}"/>`),
      "Contents/header.xml":
        strToU8(`<head version="1.4"><paraPr id="0"><margin><intent unit="HWPUNIT" value="-35"/><right unit="CHAR" value="8"/></margin><lineSpacing type="FIXED" value="50"/></paraPr>
<paraPr id="1"><switch><case required-namespace="HwpUnitChar"><margin><left unit="CHAR" value="9"/></margin><lineSpacing type="FIXED" value="10"/></case><default><margin><left value="123"/></margin><lineSpacing type="FIXED" value="21"/></default></switch></paraPr></head>`),
      "Contents/section0.xml": section("<t>A</t>"),
    });
    const [p, q] = readDocumentText(bytes).metadata.paraShapes;
    assert.deepEqual(
      [p.indent, p.marginRight, p.lineSpacing, q.marginLeft, q.lineSpacing],
      version === "1.3" ? [-35, 8, 50, 9, 10] : [-70, 17, 100, 19, 21],
    );
  }
});
test("an omitted paragraph reference differs from explicit zero and empty cells keep a line", async () => {
  const { emptyCellFixture } = await import("../fixtures/empty-cell.mjs");
  const doc = readHwpxText(emptyCellFixture());
  const [first, second] = doc.sections[0].paragraphs;
  assert.deepEqual([first.paraShapeId, second.paraShapeId], [0, 1]);
  assert.equal(doc.metadata.paraShapes[1].lineSpacing, 160);
  const [empty] = second.tables[0].cells[0].paragraphs;
  assert.equal(second.children[0], empty);
  assert.deepEqual(
    [empty.text, empty.lines[0].lineHeight, empty.lines[0].tag],
    ["", 1000, 393216],
  );
});

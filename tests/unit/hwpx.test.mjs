import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import {
  readDocumentText,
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

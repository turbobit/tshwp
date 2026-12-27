import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseBodyTextSection,
  readDocumentText,
  composeTextLines,
} from "../../packages/core/dist/index.js";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "../fixtures/empty-cell.mjs";
function rec(tag, level, bytes = Buffer.alloc(0)) {
  const header = Buffer.alloc(4);
  header.writeUInt32LE(tag + (level << 10) + (bytes.length << 20));
  return Buffer.concat([header, bytes]);
}
function slot(code, id) {
  const bytes = Buffer.alloc(16);
  bytes.writeUInt16LE(code);
  bytes.write(id, 2, "ascii");
  bytes.writeUInt16LE(code, 14);
  return bytes;
}
test("HWP picture anchor uses its own shape slot, excluding chart and nested picture records", () => {
  const anchor = slot(11, " osg");
  const control = rec(71, 1, Buffer.from(" osg\x01\0\0\0"));
  const p = parseBodyTextSection(
    Buffer.concat([
      rec(66, 0),
      rec(
        67,
        1,
        Buffer.concat([anchor, Buffer.from("💡", "utf16le"), anchor, anchor]),
      ),
      control,
      rec(76, 2),
      rec(79, 3),
      rec(85, 4),
      control,
      rec(76, 2),
      rec(85, 3),
      control,
      rec(76, 2),
      rec(85, 3),
      rec(95, 3),
    ]),
  ).paragraphs[0];
  assert.deepEqual(p.pictures, [
    { anchorOffset: 10, textPosition: 1, treatAsChar: true },
  ]);
});
test("binary tcps retains signed size, skips unpaired surrogate and honors explicit shape zero", () => {
  const payload = Buffer.alloc(24);
  payload.write("spct");
  payload.writeUInt16LE(3, 4);
  payload.writeUInt16LE(0xdc00, 6);
  payload.write("💡", 8, "utf16le");
  payload.set([3, 254, 1, 2], 12);
  payload.writeUInt32LE(0xffffffff, 16);
  const p = parseBodyTextSection(
    Buffer.concat([
      rec(66, 0),
      rec(67, 1, slot(23, "spct")),
      rec(68, 1, Buffer.from([0, 0, 0, 0, 5, 0, 0, 0])),
      rec(71, 1, payload),
    ]),
  ).paragraphs[0];
  assert.equal(p.text, "");
  assert.equal(p.overlaps[0].innerCharSize, -2);
  const [line] = composeTextLines(p);
  assert.equal(line.text, "💡");
  assert.equal(line.runs[0].charShapeId, 0);
  assert.equal(line.baselineDistance, 340);
});
test("composeText child overrides attribute while run insertion preserves raw text and scalar offsets", () => {
  const zip = unzipSync(emptyCellFixture());
  zip["Contents/section0.xml"] = strToU8(
    '<sec><p><run charPrIDRef="8"><t>가💡</t><compose circleType="SHAPE_RECTANGLE" composeText="초기" charSz="-4" composeType="OVERLAP"><composeText><![CDATA[한]]>&amp;글</composeText><charPr prIDRef="4"/></compose><t>끝</t></run></p></sec>',
  );
  const p = readDocumentText(zipSync(zip)).sections[0].paragraphs[0];
  const [line] = composeTextLines(p);
  assert.equal(p.text, "가💡끝");
  assert.deepEqual(p.charOffsets, [0, 1, 11]);
  assert.equal(line.text, "가💡한&글끝");
  assert.equal(line.runs.find((r) => r.overlap).charShapeId, 4);
  assert.deepEqual(p.overlaps[0], {
    anchorOffset: 3,
    textPosition: 2,
    text: "한&글",
    hwpWireChars: false,
    borderType: 3,
    expansion: 1,
    innerCharSize: -4,
    charShapeIds: [4],
  });
});

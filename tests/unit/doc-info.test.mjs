import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseStyle,
  parseParaShape,
  parseCharShape,
  parseDocumentProperties,
  parseIdMappings,
  parseFaceName,
  readDocInfoMetadata,
  docDataValue,
} from "../../packages/core/dist/index.js";
test("only exactly 282 bytes carry the 2024 prefix", () => {
  const b = Buffer.alloc(282);
  b.writeUInt16LE(48830);
  b.writeUInt16LE(4, 256);
  b.writeUInt32LE(0xffffffff, 278);
  const props = parseDocumentProperties(b);
  assert.equal(props.sectionCount, 4);
  assert.equal(props.caretCharPos, 0xffffffff);
  assert.equal(parseDocumentProperties(b.subarray(0, 281)).sectionCount, 48830);
  b.fill(0);
  assert.equal(props.rawData[256], 4);
  assert.equal(parseDocumentProperties(b.subarray(0, 1)).sectionCount, 1);
});
test("optional font suffixes and lossy decoding", () => {
  const b = Uint8Array.of(
    227,
    1,
    0,
    0,
    216,
    7,
    1,
    0,
    0,
    172,
    0,
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    1,
    0,
    65,
    0,
  );
  const f = parseFaceName(b);
  assert.equal(f.name, "�");
  assert.equal(f.altType, 3);
  assert.equal(f.altName, "가");
  assert.equal(f.substFont.fontType, 7);
  assert.equal(f.typeInfo[9], 9);
  assert.equal(f.defaultName, "A");
  assert.equal(parseFaceName(b.subarray(0, 7)).altName, null);
  assert.throws(() => parseFaceName(b.subarray(0, 4)), RangeError);
});
test("language counts skip empty slots without preallocation", () => {
  const b = Buffer.alloc(72);
  b.writeUInt32LE(1, 12);
  b.writeUInt32LE(0xffffffff, 68);
  assert.equal(parseIdMappings(b).trackChangeAuthorCount, 0xffffffff);
  assert.equal(parseIdMappings(b.subarray(0, 60)).memoShapeCount, 0);
  const meta = readDocInfoMetadata(
    Uint8Array.of(17, 0, 128, 4, ...b, 19, 0, 80, 0, 0, 1, 0, 65, 0),
  );
  assert.equal(meta.fontFaces[2][0].name, "A");
});
test("print method uses first matching key per record, skips trailing bytes", () => {
  const bytes = Uint8Array.of(
    1,
    0,
    0,
    0,
    9,
    0,
    0,
    0,
    6,
    64,
    6,
    0,
    5,
    0,
    0,
    0,
    6,
    64,
    6,
    0,
    3,
    0,
    0,
    0,
    0,
  );
  assert.equal(docDataValue(bytes, 0x64006), 5);
  assert.equal(docDataValue(bytes, 7), null);
  assert.equal(
    readDocInfoMetadata(Uint8Array.of(27, 0, 144, 1, ...bytes)).printMethod,
    5,
  );
});
test("named style retains signed language, Unicode names and source bytes (#1058)", () => {
  const names = Buffer.from("\u0003가💡\u0001A", "utf16le");
  const data = Buffer.concat([
    names,
    Buffer.from([1, 9, 255, 255, 7, 0, 8, 0, 10, 11]),
  ]);
  const s = parseStyle(data);
  assert.deepEqual(
    [
      s.localName,
      s.englishName,
      s.styleType,
      s.nextStyleId,
      s.langId,
      s.paraShapeId,
      s.charShapeId,
      s.lockForm,
    ],
    ["가💡", "A", 1, 9, -1, 7, 8, false],
  );
  data.fill(0);
  assert.equal(s.rawData.at(-1), 11);
  assert.equal(parseStyle(names).langId, 1042);
  assert.throws(() => parseStyle(names.subarray(0, 5)));
});
test("HWP 2024 mirrored strikes and independent center lines (#10416)", () => {
  const data = Buffer.alloc(74);
  data.writeUInt32LE(8 | (1 << 18) | (2 << 4) | (2 << 26) | (1 << 30), 46);
  data.writeUInt32LE(0x123456, 52);
  data.writeInt8(-12, 21);
  const c = parseCharShape(data.subarray(0, 70));
  assert.deepEqual(
    [c.strikethrough, c.underlineType, c.kerning, c.spacings[0], c.strikeColor],
    [true, "None", true, -12, 0x123456],
  );
  data.writeUInt32LE(0xff00, 56);
  assert.equal(parseCharShape(data).underlineType, "Center");
  assert.equal(parseCharShape(data).strikeColor, 0);
  const empty = parseCharShape(new Uint8Array());
  assert.deepEqual(
    [empty.baseSize, empty.ratios[6], empty.shadeColor],
    [1000, 100, 0xffffffff],
  );
});
test("HWP paragraph shape minimum spacing overrides legacy values and clamps overflow", () => {
  const data = Buffer.alloc(58);
  data.writeUInt32LE(1 | (5 << 2) | (2 << 23) | (4 << 25));
  data.writeInt32LE(-300, 12);
  data.writeInt32LE(140, 24);
  data.writeUInt32LE(3, 46);
  data.writeUInt32LE(0xffffffff, 50);
  data.writeUInt32LE(20, 54);
  const p = parseParaShape(data);
  assert.deepEqual(
    [
      p.lineSpacingType,
      p.lineSpacing,
      p.alignment,
      p.indent,
      p.paraLevel,
      p.headType,
    ],
    ["Minimum", 2147483647, "Split", -300, 9, "Number"],
  );
  assert.equal(parseParaShape(data.subarray(0, 42)).lineSpacing, 140);
  assert.equal(parseParaShape(new Uint8Array()).lineSpacing, 160);
});

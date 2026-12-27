import { TabDef, ParaShape, CharShape, type Style } from "../../model/style.js";
import { ByteReader } from "../../binary/byte-reader.js";
import { iterateRecords } from "./record.js";

export function parseDocumentProperties(data: Uint8Array) {
  const r = new ByteReader(data);
  // Hangul 2024 writes a 256-byte prefix in the 282-byte representation.
  if (data.length === 282) r.skip(256);
  const count = () => (r.remaining() >= 2 ? r.readU16() : 1);
  const caret = () => (r.remaining() >= 4 ? r.readU32() : 0);
  return {
    rawData: new Uint8Array(data),
    sectionCount: count(),
    pageStartNum: count(),
    footnoteStartNum: count(),
    endnoteStartNum: count(),
    pictureStartNum: count(),
    tableStartNum: count(),
    equationStartNum: count(),
    caretListId: caret(),
    caretParaId: caret(),
    caretCharPos: caret(),
  };
}
export function parseIdMappings(data: Uint8Array) {
  const r = new ByteReader(data);
  const next = () => (r.remaining() >= 4 ? r.readU32() : 0);
  return {
    binDataCount: next(),
    fontCounts: Array.from({ length: 7 }, next),
    borderFillCount: next(),
    charShapeCount: next(),
    tabDefCount: next(),
    numberingCount: next(),
    bulletCount: next(),
    paraShapeCount: next(),
    styleCount: next(),
    memoShapeCount: next(),
    trackChangeCount: next(),
    trackChangeAuthorCount: next(),
  };
}
function optional<T>(fn: () => T) {
  try {
    return fn();
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}
export function parseFaceName(data: Uint8Array) {
  const r = new ByteReader(data);
  const attr = r.readU8(),
    name = r.readHwpString();
  const substFont =
    attr & 128
      ? optional(() => ({ fontType: r.readU8(), face: r.readHwpString() }))
      : null;
  const typeInfo = attr & 64 ? optional(() => r.readBytes(10)) : null;
  const defaultName = attr & 32 ? optional(() => r.readHwpString()) : null;
  return {
    rawData: new Uint8Array(data),
    name,
    altType: attr & 3,
    substFont,
    altName: substFont?.face ?? null,
    typeInfo,
    defaultName,
  };
}
export function docDataValue(data: Uint8Array, key: number) {
  const r = new ByteReader(data);
  while (r.remaining() >= 8) {
    const id = r.readU32(),
      value = r.readU32();
    if (id === key) return value;
  }
  return null;
}
export function parseCharShape(data: Uint8Array) {
  const c = new CharShape();
  const r = new ByteReader(data);
  c.rawData = new Uint8Array(data);
  for (let i = 0; i < 7 && r.remaining() >= 2; i++) c.fontIds[i] = r.readU16();
  for (const field of [c.ratios, c.spacings, c.relativeSizes, c.charOffsets]) {
    const signed = field === c.spacings || field === c.charOffsets;
    for (let i = 0; i < 7 && r.remaining(); i++)
      field[i] = signed ? r.readI8() : r.readU8();
  }
  c.baseSize = r.remaining() >= 4 ? r.readI32() : 1000;
  const flags = r.remaining() >= 4 ? r.readU32() : 0;
  c.shadowOffsetX = r.remaining() ? r.readI8() : 0;
  c.shadowOffsetY = r.remaining() ? r.readI8() : 0;
  const color = (fallback = 0) => (r.remaining() >= 4 ? r.readU32() : fallback);
  c.textColor = color();
  c.underlineColor = color();
  c.shadeColor = color(0xffffffff);
  c.shadowColor = color(0xb2b2b2);
  c.borderFillId = r.remaining() >= 2 ? r.readU16() : 0;
  const stored = r.remaining() >= 4 ? r.readU32() : undefined;
  const bit = (n: number) => !!(flags & (1 << n));
  c.italic = bit(0);
  c.bold = bit(1);
  c.outlineType = (flags >>> 8) & 7;
  c.shadowType = (flags >>> 11) & 3;
  c.emboss = bit(13);
  c.engrave = bit(14);
  c.superscript = bit(15);
  c.subscript = bit(16);
  c.emphasisDot = (flags >>> 21) & 15;
  c.useFontSpace = bit(25);
  c.kerning = bit(30);
  c.underlineShape = (flags >>> 4) & 15;
  c.strikeShape = (flags >>> 26) & 15;
  const strike = (flags >>> 18) & 7;
  c.strikethrough = strike !== 0 && c.strikeShape <= 12;
  c.strikeColor = stored ?? (c.strikethrough ? c.textColor : 0);
  // #10416: HWP 2024 can mirror a strike in the center underline slot.
  const mirrored =
    c.strikethrough &&
    strike === 1 &&
    c.strikeShape === c.underlineShape &&
    (stored === undefined || stored === c.underlineColor);
  switch ((flags >>> 2) & 3) {
    case 1:
      c.underlineType = "Bottom";
      break;
    case 2:
      if (c.underlineShape <= 12 && !mirrored) c.underlineType = "Center";
      break;
    case 3:
      c.underlineType = "Top";
      break;
  }
  return c;
}
export function parseTabDef(data: Uint8Array) {
  const r = new ByteReader(data),
    def = new TabDef();
  def.rawData = data;
  def.attr = r.remaining() >= 4 ? r.readU32() : 0;
  def.autoTabLeft = !!(def.attr & 1);
  def.autoTabRight = !!(def.attr & 2);
  const count = r.remaining() >= 4 ? r.readU32() : 0;
  for (let i = 0; i < count && r.remaining() >= 8; i++) {
    def.tabs.push({
      position: r.readU32(),
      hwpxCasePositionChar: false,
      tabType: r.readU8(),
      fillType: r.readU8(),
    });
    r.skip(2);
  }
  return def;
}
export function parseParaShape(data: Uint8Array) {
  const p = new ParaShape(),
    r = new ByteReader(data);
  p.rawData = new Uint8Array(data);
  const word = () => (r.remaining() >= 4 ? r.readU32() : 0);
  const signed = (fallback = 0) =>
    r.remaining() >= 4 ? r.readI32() : fallback;
  const ref = () => (r.remaining() >= 2 ? r.readU16() : 0);
  const flags = word();
  p.condenseMinSpace = Math.min(75, (flags >>> 9) & 127);
  p.marginLeft = signed();
  p.marginRight = signed();
  p.indent = signed();
  p.spacingBefore = signed();
  p.spacingAfter = signed();
  p.lineSpacing = signed(160);
  p.lineSpacingType =
    (["Percent", "Fixed", "SpaceOnly", "Minimum"] as const)[flags & 3] ??
    "Percent";
  p.alignment =
    (["Justify", "Left", "Right", "Center", "Distribute", "Split"] as const)[
      (flags >>> 2) & 7
    ] ?? "Justify";
  p.tabDefId = ref();
  p.numberingId = ref();
  p.borderFillId = ref();
  p.borderSpacing = Array.from({ length: 4 }, () =>
    r.remaining() >= 2 ? r.readI16() : 0,
  );
  const attr2 = word();
  p.autoSpaceKrEn = !!(attr2 & 16);
  p.autoSpaceKrNum = !!(attr2 & 32);
  p.englishBreakUnit = (flags >>> 5) & 3;
  p.koreanBreakUnit = (flags >>> 7) & 1;
  const attr3 = word(),
    v2 = word(),
    tail = word();
  if ((attr3 & 31) === 3) {
    p.lineSpacingType = "Minimum";
    p.lineSpacing = Math.min(2147483647, v2);
  }
  p.headType =
    (["None", "Outline", "Number", "Bullet"] as const)[(flags >>> 23) & 3] ??
    "None";
  p.paraLevel = Math.max((flags >>> 25) & 7, Math.min(9, tail));
  return p;
}
export function parseStyle(data: Uint8Array): Style {
  const r = new ByteReader(data);
  return {
    localName: r.readHwpString(),
    englishName: r.readHwpString(),
    styleType: r.remaining() ? r.readU8() : 0,
    nextStyleId: r.remaining() ? r.readU8() : 0,
    langId: r.remaining() >= 2 ? r.readI16() : 1042,
    paraShapeId: r.remaining() >= 2 ? r.readU16() : 0,
    charShapeId: r.remaining() >= 2 ? r.readU16() : 0,
    lockForm: false,
    rawData: new Uint8Array(data),
  };
}
export function readDocInfoMetadata(data: Uint8Array) {
  let properties: ReturnType<typeof parseDocumentProperties> | null = null;
  let mappings: ReturnType<typeof parseIdMappings> | null = null;
  let printMethod: number | null = null;
  const fontFaces = Array.from(
    { length: 7 },
    (): ReturnType<typeof parseFaceName>[] => [],
  );
  const tabDefs: TabDef[] = [];
  const paraShapes: ParaShape[] = [];
  const styles: Style[] = [];
  const charShapes: CharShape[] = [];
  let language = 0;
  for (const record of iterateRecords(data)) {
    switch (record.tagId) {
      case 16:
        properties = parseDocumentProperties(record.data);
        break;
      case 17:
        mappings = parseIdMappings(record.data);
        break;
      case 19: {
        const face = parseFaceName(record.data);
        while (
          language < 7 &&
          (fontFaces[language]?.length ?? 0) >=
            (mappings?.fontCounts[language] ?? 0)
        )
          language++;
        fontFaces[language]?.push(face);
        break;
      }
      case 21:
        charShapes.push(parseCharShape(record.data));
        break;
      case 22:
        tabDefs.push(parseTabDef(record.data));
        break;
      case 25:
        paraShapes.push(parseParaShape(record.data));
        break;
      case 26:
        styles.push(parseStyle(record.data));
        break;
      case 27:
        printMethod = docDataValue(record.data, 0x64006) ?? printMethod;
        break;
    }
  }
  return {
    properties,
    mappings,
    fontFaces,
    printMethod,
    styles,
    charShapes,
    tabDefs,
    paraShapes,
  };
}

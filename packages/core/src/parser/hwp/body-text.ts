import { PageDef, ColumnDef } from "../../model/page.js";
import { ByteReader } from "../../binary/byte-reader.js";
import {
  normalizeLines,
  type Paragraph,
  type PictureAnchor,
  type TabExtension,
  type Table,
  type TableCell,
  type TextSection,
  type LineSegment,
} from "../../model/section.js";
import { iterateRecords } from "./record.js";

const SHAPE_LINE = 78,
  SHAPE_PICTURE = 85,
  CHART_DATA = 95;
const TCPS = 0x74637073;
function overlapData(data: Uint8Array) {
  const r = new ByteReader(data);
  const count = r.remaining() >= 2 ? r.readU16() : 0;
  let raw = "";
  for (let i = 0; i < count && r.remaining() >= 2; i++)
    raw += String.fromCharCode(r.readU16());
  // Drop isolated UTF-16 halves in tcps payloads as the native parser does.
  const text = raw.replace(/[\ud800-\udfff]/gu, "");
  const borderType = r.remaining() ? r.readU8() : 0;
  const innerCharSize = r.remaining() ? r.readI8() : 0;
  const expansion = r.remaining() ? r.readU8() : 0;
  const styles = r.remaining() ? r.readU8() : 0;
  const charShapeIds: number[] = [];
  for (let i = 0; i < styles && r.remaining() >= 4; i++)
    charShapeIds.push(r.readU32());
  return {
    hwpWireChars: true,
    text,
    borderType,
    innerCharSize,
    expansion,
    charShapeIds,
  };
}
const TABLE = 0x74626c20;
const GSO = 0x67736f20;
export function parseParagraphText(
  data: Uint8Array,
  onTable?: (textPosition: number, anchorOffset: number) => void,
  onShape?: (textPosition: number, anchorOffset: number) => void,
  onOverlap?: (textPosition: number, anchorOffset: number) => void,
) {
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  let text = "";
  const charOffsets: number[] = [];
  let tabExtended: TabExtension[] | undefined;
  const unpairedSurrogates: [number, number][] = [];
  for (let i = 0; i + 1 < data.length; ) {
    const offset = i / 2;
    const u = view.getUint16(i, true);
    i += 2;
    if (u === 13) break;
    let value: string;
    if (u >= 1 && u <= 23 && u !== 10) {
      if (u === 23 && i + 14 <= data.length && view.getUint32(i, true) === TCPS)
        onOverlap?.(charOffsets.length, offset);
      if (u === 11 && i + 14 <= data.length) {
        const id = view.getUint32(i, true);
        if (id === TABLE) onTable?.(charOffsets.length, offset);
        if (id === GSO) onShape?.(charOffsets.length, offset);
      }
      if (u === 9) {
        const ext: TabExtension = [0, 0, 0, 0, 0, 0, 0];
        for (let k = 0; k < 7 && i + 2 * k + 1 < data.length; k++)
          ext[k] = view.getUint16(i + 2 * k, true);
        tabExtended ??= [];
        tabExtended.push(ext);
      }
      i += 14;
      if (u !== 9 && u !== 18) continue;
      value = u === 9 ? "\t" : " ";
    } else if (u < 32) {
      switch (u) {
        case 10:
          value = "\n";
          break;
        case 24:
          value = "\u00ad";
          break;
        case 25:
          value = " ";
          break;
        case 30:
          value = "\u00a0";
          break;
        case 31:
          value = "\u2007";
          break;
        default:
          continue;
      }
    } else if (u >= 0xd800 && u <= 0xdfff) {
      const low = i + 1 < data.length ? view.getUint16(i, true) : 0;
      if (u < 0xdc00 && low >= 0xdc00 && low < 0xe000) {
        value = String.fromCharCode(u, low);
        i += 2;
      } else {
        unpairedSurrogates.push([charOffsets.length, u]);
        value = "□";
      }
    } else value = String.fromCharCode(u);
    charOffsets.push(offset);
    text += value;
  }
  return tabExtended
    ? { text, charOffsets, unpairedSurrogates, tabExtended }
    : { text, charOffsets, unpairedSurrogates };
}
export function parseLineSegments(data: Uint8Array, preserveTag = false) {
  const r = new ByteReader(data);
  const lines: LineSegment[] = [];
  while (r.remaining() >= 36)
    lines.push({
      textStart: r.readU32(),
      verticalPos: r.readI32(),
      lineHeight: r.readI32(),
      textHeight: r.readI32(),
      baselineDistance: r.readI32(),
      lineSpacing: r.readI32(),
      columnStart: r.readI32(),
      segmentWidth: r.readI32(),
      tag: preserveTag ? r.readU32() : r.readU32() & 0x7fffffff,
    });
  return normalizeLines(lines);
}
export interface HwpParagraph extends Paragraph {
  charCount: number;
  charCountMsb: boolean;
  controlMask: number;
  rawHeaderExtra: Uint8Array;
  unpairedSurrogates: [number, number][];
  children: HwpParagraph[];
}
function paragraph(data: Uint8Array): HwpParagraph {
  const r = new ByteReader(data);
  const word = r.remaining() >= 4 ? r.readU32() : 0;
  return {
    charCount: word & 0x7fffffff,
    charCountMsb: word >= 0x80000000,
    controlMask: data.length >= 8 ? r.readU32() : 0,
    paraShapeId: data.length >= 10 ? r.readU16() : 0,
    styleId: data.length >= 11 ? r.readU8() : 0,
    breakFlags: data.length >= 12 ? r.readU8() : 0,
    rawHeaderExtra: data.length > 12 ? r.readRemaining() : new Uint8Array(),
    text: "",
    charOffsets: [],
    charShapes: [],
    lines: [],
    children: [],
    unpairedSurrogates: [],
  };
}
function padding(d: DataView, offset: number) {
  const read = (i: number) => (i + 2 <= d.byteLength ? d.getInt16(i, true) : 0);
  return {
    left: read(offset),
    right: read(offset + 2),
    top: read(offset + 4),
    bottom: read(offset + 6),
  };
}
export function parseColumnDef(data: Uint8Array) {
  const r = new ByteReader(data),
    c = new ColumnDef();
  const short = () => (r.remaining() >= 2 ? r.readI16() : 0);
  const flags = short();
  c.columnType =
    (flags & 3) === 1
      ? "Distribute"
      : (flags & 3) === 2
        ? "Parallel"
        : "Normal";
  c.columnCount = (flags >>> 2) & 255;
  c.direction =
    ((flags >>> 10) & 3) === 1
      ? "RightToLeft"
      : ((flags >>> 10) & 3) === 2
        ? "Mirror"
        : "LeftToRight";
  c.sameWidth = !!(flags & 4096);
  if (
    !c.sameWidth &&
    c.columnCount &&
    !(c.columnCount === 1 && data.length === 12)
  ) {
    short();
    for (let i = 0; i < c.columnCount; i++) {
      c.widths.push(short());
      c.gaps.push(short());
    }
    c.proportionalWidths = true;
  } else {
    c.spacing = short();
    short();
  }
  c.separatorType = r.remaining() ? r.readU8() : 0;
  c.separatorWidth = r.remaining() ? r.readU8() : 0;
  c.separatorColor = r.remaining() >= 4 ? r.readU32() : 0;
  return c;
}
export function parsePageDef(data: Uint8Array) {
  const p = PageDef.a4Default(),
    r = new ByteReader(data);
  for (const key of [
    "width",
    "height",
    "marginLeft",
    "marginRight",
    "marginTop",
    "marginBottom",
    "marginHeader",
    "marginFooter",
    "marginGutter",
    "attr",
  ] as const) {
    if (r.remaining() < 4) break;
    p[key] = r.readU32();
  }
  p.landscape = !!(p.attr & 1);
  const binding = (p.attr >>> 1) & 3;
  p.binding =
    binding === 1 ? "DuplexSided" : binding === 2 ? "TopFlip" : "SingleSided";
  return p;
}
export function parseBodyTextSection(
  data: Uint8Array,
  preserveTag = false,
): TextSection & { paragraphs: HwpParagraph[] } {
  const paragraphs: HwpParagraph[] = [];
  const stack: {
    level: number;
    para: HwpParagraph;
    shapeAnchors?: { textPosition: number; anchorOffset: number }[];
    shapeIndex?: number;
    overlapAnchors?: { textPosition: number; anchorOffset: number }[];
    anchors?: { textPosition: number; anchorOffset: number }[];
  }[] = [];
  const shapes: {
    level: number;
    owner: Paragraph;
    anchor: PictureAnchor;
    base?: number;
    component?: number;
    chart: boolean;
  }[] = [];
  function closeShapes(level: number) {
    while (shapes.length && (shapes.at(-1)?.level ?? -1) >= level) {
      const shape = shapes.pop();
      if (shape?.component === SHAPE_PICTURE && !shape.chart) {
        shape.owner.pictures ??= [];
        shape.owner.pictures.push(shape.anchor);
      }
    }
  }
  const tables: {
    placement: Pick<
      Table,
      "treatAsChar" | "textPosition" | "anchorOffset" | "height"
    >;
    level: number;
    owner: Paragraph;
    outerMargin: Table["outerMargin"];
    table?: Table;
    cell?: TableCell;
  }[] = [];
  let pageDef = new PageDef(),
    sectionControl = false;
  let tailStart = -1;
  for (const record of iterateRecords(data)) {
    while (stack.length && (stack.at(-1)?.level ?? -1) >= record.level)
      stack.pop();
    const parent = stack.at(-1);
    closeShapes(record.level);
    const currentShape = shapes.at(-1);
    if (currentShape) {
      currentShape.base ??= record.level;
      if (record.tagId === CHART_DATA) currentShape.chart = true;
      if (
        record.level <= currentShape.base + 1 &&
        record.tagId >= SHAPE_LINE &&
        record.tagId <= SHAPE_PICTURE
      )
        currentShape.component = record.tagId;
    }
    const controlId =
      record.tagId === 71 && record.data.length >= 4
        ? new ByteReader(record.data).readU32()
        : undefined;
    if (
      parent &&
      parent.level + 1 === record.level &&
      record.tagId === 71 &&
      controlId !== 0x73656364 &&
      controlId !== 0x636f6c64 &&
      !parent.para.text
    )
      parent.para.hasContentControl = true;
    if (parent && controlId === GSO) {
      const index = parent.shapeIndex ?? 0;
      parent.shapeIndex = index + 1;
      const source = parent.shapeAnchors?.[index];
      const anchor = {
        textPosition: source?.textPosition ?? parent.para.charOffsets.length,
        anchorOffset:
          source?.anchorOffset ?? Math.max(0, parent.para.charCount - 9),
        treatAsChar: record.data.length >= 8 && !!((record.data[4] ?? 0) & 1),
      };
      shapes.push({
        level: record.level,
        owner: parent.para,
        anchor,
        chart: false,
      });
    }
    if (record.level <= 1) {
      sectionControl =
        record.level === 1 && parent !== undefined && controlId === 0x73656364;
      if (sectionControl) pageDef = new PageDef();
    }
    if (sectionControl && record.level === 2 && record.tagId === 73)
      pageDef = parsePageDef(record.data);
    while (tables.length && (tables.at(-1)?.level ?? -1) >= record.level)
      tables.pop();
    if (parent && controlId === TABLE) {
      const data = record.data;
      parent.para.hasControls = true;
      const d = new DataView(data.buffer, data.byteOffset, data.length);
      const anchor = parent.anchors?.[parent.para.tables?.length ?? 0];
      tables.push({
        placement: {
          treatAsChar: d.byteLength >= 8 && !!(d.getUint32(4, true) & 1),
          height: d.byteLength >= 24 ? d.getUint32(20, true) : 0,
          textPosition: anchor?.textPosition ?? parent.para.charOffsets.length,
          anchorOffset:
            anchor?.anchorOffset ?? Math.max(0, parent.para.charCount - 9),
        },
        level: record.level,
        owner: parent.para,
        outerMargin: padding(
          new DataView(data.buffer, data.byteOffset, data.length),
          data.length >= 36 ? 28 : data.length,
        ),
      });
      continue;
    }
    const active = tables.at(-1);
    if (active && record.level === active.level + 1) {
      const d = new DataView(
        record.data.buffer,
        record.data.byteOffset,
        record.data.length,
      );
      const u16 = (i: number) =>
        i + 2 <= d.byteLength ? d.getUint16(i, true) : 0;
      const u32 = (i: number) =>
        i + 4 <= d.byteLength ? d.getUint32(i, true) : 0;
      if (record.tagId === 77) {
        const border = 18 + 2 * u16(4);
        const zones: Table["zones"] = [];
        const count = u16(border + 2);
        for (
          let i = 0, pos = border + 4;
          i < count && pos + 10 <= d.byteLength;
          i++, pos += 10
        ) {
          zones.push({
            startRow: u16(pos),
            startCol: u16(pos + 2),
            endRow: u16(pos + 4),
            endCol: u16(pos + 6),
            borderFillId: u16(pos + 8),
          });
        }
        const split = u32(0) & 3;
        active.table = {
          ...active.placement,
          padding: padding(d, 10),
          outerMargin: active.outerMargin,
          borderFillId: u16(border),
          zones,
          pageBreak: split === 2 ? "RowBreak" : split ? "CellBreak" : "None",
          rowCount: u16(4),
          colCount: u16(6),
          repeatHeader: !!(u32(0) & 4),
          cellSpacing: d.byteLength >= 10 ? d.getInt16(8, true) : 0,
          cells: [],
        };
        active.owner.tables ??= [];
        active.owner.tables.push(active.table);
        delete active.cell;
      } else if (record.tagId === 72 && active.table) {
        active.cell = {
          verticalAlign:
            (["Top", "Center", "Bottom", "Top"] as const)[
              (u32(2) >>> 21) & 3
            ] ?? "Top",
          padding: padding(d, 24),
          applyInnerMargin: !!(u16(6) & 1),
          col: u16(8),
          row: u16(10),
          colSpan: u16(12) || 1,
          rowSpan: u16(14) || 1,
          width: u32(16),
          height: u32(20),
          isHeader: !!(u16(6) & 4),
          borderFillId: u16(32),
          paragraphs: [],
        };
        active.table.cells.push(active.cell);
      }
    }
    if (record.tagId === 66) {
      const para = paragraph(record.data);
      if (active?.owner === parent?.para) active?.cell?.paragraphs.push(para);
      if (!record.level) tailStart = -1;
      (parent?.para.children ?? paragraphs).push(para);
      stack.push({ level: record.level, para });
      continue;
    }
    if (
      record.level === 1 &&
      (record.tagId === 72 || record.tagId === 93) &&
      tailStart < 0 &&
      paragraphs.length
    )
      tailStart = paragraphs.at(-1)?.children.length ?? 0;
    if (!parent || parent.level + 1 !== record.level) continue;
    const p = parent.para;
    switch (record.tagId) {
      case 71:
        p.hasControls = true;
        if (controlId === TCPS) {
          p.overlaps ??= [];
          const source = parent.overlapAnchors?.[p.overlaps.length];
          p.overlaps.push({
            ...overlapData(record.data.subarray(4)),
            textPosition: source?.textPosition ?? p.charOffsets.length,
            anchorOffset: source?.anchorOffset ?? Math.max(0, p.charCount - 9),
          });
        }
        if (controlId === 0x636f6c64) {
          p.columns ??= [];
          p.columns.push(parseColumnDef(record.data.subarray(4)));
        }
        break;
      case 67:
        delete p.tabExtended;
        delete parent.anchors;
        delete parent.shapeAnchors;
        delete parent.overlapAnchors;
        delete parent.shapeIndex;
        Object.assign(
          p,
          parseParagraphText(
            record.data,
            (textPosition, anchorOffset) => {
              parent.anchors ??= [];
              parent.anchors.push({ textPosition, anchorOffset });
            },
            (textPosition, anchorOffset) => {
              parent.shapeAnchors ??= [];
              parent.shapeAnchors.push({ textPosition, anchorOffset });
            },
            (textPosition, anchorOffset) => {
              parent.overlapAnchors ??= [];
              parent.overlapAnchors.push({ textPosition, anchorOffset });
            },
          ),
        );
        break;
      case 68: {
        const r = new ByteReader(record.data);
        p.charShapes = [];
        while (r.remaining() >= 8)
          p.charShapes.push({
            startPos: r.readU32(),
            charShapeId: r.readU32(),
          });
        break;
      }
      case 69:
        p.lines = parseLineSegments(record.data, preserveTag);
        break;
    }
  }
  closeShapes(0);
  const last = paragraphs.at(-1);
  if (last && tailStart >= 0) last.children.length = tailStart;
  return { paragraphs, pageDef };
}

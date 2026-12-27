export interface LineSegment {
  textStart: number;
  verticalPos: number;
  lineHeight: number;
  textHeight: number;
  baselineDistance: number;
  lineSpacing: number;
  columnStart: number;
  segmentWidth: number;
  tag: number;
}
export interface Padding {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface TableZone {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
  borderFillId: number;
}
export function effectivePadding(c: TableCell, defaults: Padding): Padding {
  const pick = (key: keyof Padding) =>
    c.applyInnerMargin && c.padding[key] >= 0 ? c.padding[key] : defaults[key];
  return {
    left: pick("left"),
    right: pick("right"),
    top: pick("top"),
    bottom: pick("bottom"),
  };
}
export interface TableCell {
  verticalAlign?: "Top" | "Center" | "Bottom";
  padding: Padding;
  applyInnerMargin: boolean;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  width: number;
  height: number;
  borderFillId: number;
  isHeader: boolean;
  paragraphs: Paragraph[];
}
export interface Table {
  treatAsChar: boolean;
  textPosition: number;
  anchorOffset: number;
  height: number;
  padding: Padding;
  outerMargin: Padding;
  borderFillId: number;
  zones: TableZone[];
  /** Paragraph-relative HWPX top-and-bottom wrap. Offsets in HWPUNIT. */
  paragraphBlock?: { align: "LEFT" | "CENTER" | "RIGHT"; x: number; y: number };
  pageBreak: "None" | "CellBreak" | "RowBreak";
  rowCount: number;
  colCount: number;
  cellSpacing: number;
  repeatHeader: boolean;
  cells: TableCell[];
}
export type TabExtension = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export function isUnspecifiedTab(ext: TabExtension) {
  return (
    ext[0] === 0 &&
    ext[1] === 0 &&
    (ext[2] === 0 || ext[2] === 0x100) &&
    ext[3] === 0 &&
    ext[4] === 0 &&
    ext[5] === 0
  );
}
export interface CharOverlap {
  hwpWireChars: boolean;
  anchorOffset: number;
  textPosition: number;
  text: string;
  borderType: number;
  innerCharSize: number;
  expansion: number;
  charShapeIds: number[];
}
export interface PictureAnchor {
  anchorOffset: number;
  textPosition: number;
  treatAsChar: boolean;
}
export interface Paragraph {
  needsReflow?: boolean;
  pictures?: PictureAnchor[];
  overlaps?: CharOverlap[];
  tabExtended?: TabExtension[];
  charCount?: number;
  hwpxAxisShift?: number;
  hasControls?: boolean;
  /** Presence of a non-setup control for empty-text paragraph queries. */
  hasContentControl?: boolean;
  /** Leading HWPX horizontal section and single column descriptors only. */
  hwpxTextSetup?: boolean;
  columns?: import("./page.js").ColumnDef[];
  tables?: Table[];
  text: string;
  /** One HWP UTF-16 offset per Unicode scalar, including gaps for controls. */
  charOffsets: number[];
  charShapes: { startPos: number; charShapeId: number }[];
  lines: LineSegment[];
  styleId: number;
  paraShapeId: number;
  breakFlags: number;
  children: Paragraph[];
}
export interface TextSection {
  pageDef: import("./page.js").PageDef;
  paragraphs: Paragraph[];
}
export function normalizeLines(lines: LineSegment[]) {
  return lines.some((s) => s.lineHeight !== 0 || s.textHeight !== 0)
    ? lines
    : [];
}
export function* paragraphsInOrder(section: TextSection) {
  const stack = [section.paragraphs.values()];
  while (stack.length) {
    const next = stack.at(-1)?.next();
    if (!next || next.done) {
      stack.pop();
      continue;
    }
    yield next.value;
    if (next.value.children.length) stack.push(next.value.children.values());
  }
}

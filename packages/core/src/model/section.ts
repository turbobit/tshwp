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
export interface TableCell {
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
  rowCount: number;
  colCount: number;
  cellSpacing: number;
  repeatHeader: boolean;
  cells: TableCell[];
}
export interface Paragraph {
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

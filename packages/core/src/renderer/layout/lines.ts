import type { Paragraph } from "../../model/section.js";
export interface ComposedTextLine {
  text: string;
  charStart: number;
  hasLineBreak: boolean;
  lineHeight: number;
  baselineDistance: number;
  lineSpacing: number;
  columnStart: number;
  segmentWidth: number;
}
function lowerBound(values: number[], pos: number) {
  let lo = 0,
    hi = values.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if ((values[mid] ?? Infinity) < pos) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function slotBoundary(p: Paragraph, pos: number) {
  const offsets = p.charOffsets,
    first = offsets[0],
    last = offsets.at(-1);
  const end = (p.charCount ?? 0) - 1;
  if (first === undefined || last === undefined || pos >= end) return true;
  const aligned = (a: number, b: number) =>
    a > b || (b - a) % 8 !== 0 || (pos - a) % 8 === 0;
  if (pos < first) return aligned(0, first);
  if (pos > last) {
    const tail = p.text.at(-1);
    if (!tail) return true;
    const width = tail === "\t" ? 8 : /[\udc00-\udfff]/.test(tail) ? 2 : 1;
    return pos >= last + width && aligned(last + width, end);
  }
  const next = lowerBound(offsets, pos);
  const a = offsets[next - 1],
    b = offsets[next];
  if (a === undefined || b === undefined || b === pos) return true;
  const width = (b - a) % 8 || 8;
  return pos >= a + width && aligned(a + width, b);
}

// Decide once for the whole paragraph. Stored coordinates must survive serialization.
export function lineTextStarts(p: Paragraph): number[] {
  const starts = p.lines.map((l) => l.textStart);
  const shift = p.hwpxAxisShift ?? 0;
  if (!shift) return starts;
  const count = p.charCount;
  if (
    count &&
    starts.some((raw) => {
      if (!raw) return false;
      const lifted = raw + shift;
      return (
        lifted > count || (!slotBoundary(p, lifted) && slotBoundary(p, raw))
      );
    })
  )
    return starts;
  return starts.map((raw) => (raw === 0 ? 0 : raw + shift));
}
// Initial composition before font-dependent reflow, matching stored_lines_runs.inc.rs.
export function composeTextLines(p: Paragraph): ComposedTextLine[] {
  const lines: ComposedTextLine[] = [];
  const chars = Array.from(p.text);
  if (!p.lines.length) {
    let nonSpaceEnd = chars.length;
    while (
      nonSpaceEnd &&
      [" ", "\t", "\u3000"].includes(chars[nonSpaceEnd - 1] ?? "")
    )
      nonSpaceEnd--;
    for (let start = 0; start < chars.length; ) {
      const limit = Math.min(start + 45, chars.length);
      let end = limit;
      if (limit < chars.length)
        for (let i = limit - 1; i >= start + 22; i--) {
          if (chars[i] === " " || chars[i] === "\t") {
            end = i + 1;
            break;
          }
        }
      for (let i = start; i < limit; i++)
        if (chars[i] === "\n") {
          end = i + 1;
          break;
        }
      if (end >= nonSpaceEnd) end = chars.length;
      lines.push({
        text: chars.slice(start, end).join(""),
        charStart: start,
        hasLineBreak: end < chars.length,
        lineHeight: 400,
        baselineDistance: 320,
        lineSpacing: 0,
        columnStart: 0,
        segmentWidth: 0,
      });
      start = end;
    }
    return lines;
  }
  const starts = lineTextStarts(p);
  const boundary = (pos: number) =>
    p.charOffsets.length
      ? lowerBound(p.charOffsets, pos)
      : Math.min(pos, chars.length);
  for (const [i, line] of p.lines.entries()) {
    const start = boundary(starts[i] ?? line.textStart);
    const end = Math.max(
      start,
      boundary(starts[i + 1] ?? (p.charCount || chars.length + 1)),
    );
    let height = Math.max(line.lineHeight, line.textHeight);
    const next = p.lines[i + 1];
    if (
      next &&
      !p.hasControls &&
      !(line.tag & 0x80000000) &&
      !(next.tag & 0x80000000) &&
      line.lineHeight > 0 &&
      line.lineSpacing >= 0 &&
      next.textStart > line.textStart &&
      next.columnStart === line.columnStart &&
      next.segmentWidth === line.segmentWidth
    ) {
      const h = next.verticalPos - line.verticalPos - line.lineSpacing;
      if (h > 0 && h < line.lineHeight) height = h;
    }
    const push = (from: number, to: number, hasLineBreak: boolean) => {
      lines.push({
        text: chars.slice(from, to).join(""),
        charStart: from,
        hasLineBreak,
        lineHeight: height,
        baselineDistance: line.baselineDistance,
        lineSpacing: line.lineSpacing,
        columnStart: line.columnStart,
        segmentWidth: line.segmentWidth,
      });
    };
    let from = start;
    for (let j = start; j < end; j++)
      if (chars[j] === "\n") {
        push(from, j, true);
        from = j + 1;
      }
    if (from < end || start === end) push(from, end, false);
  }
  return lines;
}

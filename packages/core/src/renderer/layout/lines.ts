import { overlapRuns } from "../reading.js";
import type { Paragraph, CharOverlap } from "../../model/section.js";
import { detectLangCategory, isLangNeutral } from "../language.js";
export interface ComposedRun {
  overlap?: CharOverlap;
  text: string;
  charShapeId: number;
  language: number;
}

// Adjacent references can have the same style yet reset punctuation inheritance.
function rowSplitter(p: Paragraph, chars: string[]) {
  const shapes = p.charShapes ?? [];
  const offsets = p.charOffsets ?? [];
  const boundaries = new Map<number, number>();
  for (const shape of shapes)
    boundaries.set(lowerBound(offsets, shape.startPos), shape.charShapeId);
  const positions = [...boundaries.keys()].sort((a, b) => a - b);
  const fallback = shapes[0]?.charShapeId ?? 0;
  return (from: number, to: number) => {
    const runs: ComposedRun[] = [];
    if (from >= to) return runs;
    if (
      !p.lines.length &&
      (offsets.length !== chars.length || !shapes.length)
    ) {
      return [
        {
          text: chars.slice(from, to).join(""),
          charShapeId: fallback,
          language: 0,
        },
      ];
    }
    let start = from;
    let k = lowerBound(positions, from + 1);
    let id = boundaries.get(positions[k - 1] ?? -1) ?? fallback;
    function emit(end: number) {
      if (start >= end) return;
      let language = 0;
      for (let i = start; i < end && !language; i++)
        language = detectLangCategory(chars[i] ?? "");
      for (let i = start; i < end; i++) {
        const ch = chars[i] ?? "";
        if (isLangNeutral(ch)) continue;
        const slot = detectLangCategory(ch);
        if (slot === language) continue;
        if (start < i)
          runs.push({
            text: chars.slice(start, i).join(""),
            charShapeId: id,
            language,
          });
        start = i;
        language = slot;
      }
      runs.push({
        text: chars.slice(start, end).join(""),
        charShapeId: id,
        language,
      });
      start = end;
    }
    while (k < positions.length) {
      const pos = positions[k++];
      if (pos === undefined || pos >= to) break;
      const pair =
        /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}]/u.test(
          chars[pos - 1] ?? "",
        ) && /[\u{e0100}-\u{e01ef}]/u.test(chars[pos] ?? "");
      emit(pos + Number(pair));
      id = boundaries.get(pos) ?? fallback;
    }
    emit(to);
    return runs;
  };
}
/** Resolve style runs without consulting stale line breaks after editing. */
export function paragraphTextRuns(p: Paragraph) {
  const chars = Array.from(p.text);
  if (chars.length !== p.charOffsets.length)
    throw new RangeError("Invalid scalar offset count");
  if (
    p.overlaps?.length ||
    p.children.length ||
    p.pictures?.length ||
    p.tables?.length ||
    p.columns?.length ||
    p.hasControls
  )
    throw new Error("Expected plain paragraph");
  return rowSplitter(p, chars)(0, chars.length);
}
export interface ComposedTextLine {
  sourceLine?: number;
  runs: ComposedRun[];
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
  const objectOffsets = new Set<number>();
  if (!p.text && !p.charOffsets.length && count && count % 8 === 1) {
    for (const overlap of p.overlaps ?? [])
      objectOffsets.add(overlap.anchorOffset);
    for (const t of p.tables ?? [])
      if (t.treatAsChar) objectOffsets.add(t.anchorOffset);
    for (const pic of p.pictures ?? [])
      if (pic.treatAsChar) objectOffsets.add(pic.anchorOffset);
  }
  if (
    count &&
    starts.some((raw) => {
      if (!raw) return false;
      const lifted = raw + shift;
      return (
        (lifted >= count - 1 && raw % 8 === 0 && objectOffsets.has(raw)) ||
        lifted > count ||
        (!slotBoundary(p, lifted) && slotBoundary(p, raw))
      );
    })
  )
    return starts;
  return starts.map((raw) => (raw === 0 ? 0 : raw + shift));
}
// Initial composition before font-dependent reflow, matching stored_lines_runs.inc.rs.
function composeBody(p: Paragraph): ComposedTextLine[] {
  const lines: ComposedTextLine[] = [];
  const chars = Array.from(p.text);
  const split = rowSplitter(p, chars);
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
        runs: split(start, end),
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
  const tables = p.tables?.filter((t) => t.treatAsChar);
  const inline = tables?.length
    ? new Set(tables.map((t) => t.textPosition))
    : undefined;
  if (inline)
    for (const picture of p.pictures ?? [])
      if (picture.treatAsChar) inline.add(picture.textPosition);
  function objectAfter(pos: number) {
    while (inline) {
      if (inline.has(pos)) return true;
      const ch = chars[pos++];
      if (!ch || ch === "\n" || ch === "\r" || !/^\p{White_Space}$/u.test(ch))
        break;
    }
    return false;
  }
  const owned = inline ? new Set<number>() : undefined;
  if (
    owned &&
    tables &&
    !p.lines.some((l) => l.tag & 0x80000000) &&
    chars.every(
      (ch) =>
        ch <= "\u001f" || ch === "\ufffc" || /^\p{White_Space}$/u.test(ch),
    )
  ) {
    const seen = new Set<number>();
    for (const pic of p.pictures ?? [])
      if (pic.treatAsChar)
        seen.add(lowerBound(starts, pic.anchorOffset + 1) - 1);
    for (const table of tables) {
      const index = lowerBound(starts, table.anchorOffset + 1) - 1;
      const line = p.lines[index];
      if (seen.has(index)) owned.delete(index);
      else if (
        line &&
        line.lineHeight ===
          table.height + table.outerMargin.top + table.outerMargin.bottom
      )
        owned.add(index);
      seen.add(index);
    }
  }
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
        sourceLine: i,
        runs: split(from, to),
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
    if (inline) {
      const smallText =
        line.textHeight > 0 &&
        line.textHeight < Math.trunc(line.lineHeight / 3);
      if (smallText) height = line.textHeight;
      let br = start;
      while (br < end && chars[br] !== "\n") br++;
      if (br < end) {
        let cleanEnd = end;
        while (cleanEnd > br + 1 && chars[cleanEnd - 1] === "\n") cleanEnd--;
        const previous = lines.at(-1);
        const following = p.lines[i + 2];
        const nextEnd = boundary(starts[i + 2] ?? 0);
        const nextBreakBeforeObject =
          next &&
          following &&
          !((line.tag | next.tag | following.tag) & 0x80000000) &&
          boundary(starts[i + 1] ?? 0) === end &&
          nextEnd > end &&
          chars[nextEnd - 1] === "\n" &&
          chars.indexOf("\n", end) === nextEnd - 1 &&
          objectAfter(nextEnd);
        const keep =
          next &&
          cleanEnd === br + 1 &&
          previous?.charStart !== start &&
          (objectAfter(end) ||
            (end === br + 1 &&
              ((line.tag & next.tag & 0x80000000) !== 0 ||
                nextBreakBeforeObject ||
                owned?.has(i))));
        if (br > start && previous && !keep) {
          for (const run of split(start, br)) previous.runs.push(run);
          previous.text += chars.slice(start, br).join("");
          previous.hasLineBreak = true;
        } else if (br > start || keep) {
          height = smallText ? line.textHeight : line.lineHeight;
          push(start, br, true);
        }
        if (!keep) {
          height = line.lineHeight;
          push(br + 1, cleanEnd, cleanEnd < end);
        }
        continue;
      }
    }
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
// Control text occupies a stream slot but does not change the visible text indices.
export function composeTextLines(p: Paragraph): ComposedTextLine[] {
  const lines = composeBody(p);
  if (!p.overlaps?.length) return lines;
  const insertions = overlapRuns(p);
  if (!lines.length) {
    return [
      {
        runs: insertions,
        text: insertions.map((r) => r.text).join(""),
        charStart: 0,
        lineHeight: 400,
        baselineDistance: 340,
        lineSpacing: 0,
        columnStart: 0,
        segmentWidth: 0,
        hasLineBreak: false,
      },
    ];
  }
  let offset = 0,
    index = 0;
  function insertAtOffset(runs: ComposedRun[]) {
    while (insertions[index]?.overlap.textPosition === offset) {
      const item = insertions[index++];
      if (item) runs.push(item);
    }
  }
  for (const line of lines) {
    if (index >= insertions.length) break;
    const runs: ComposedRun[] = [];
    if (!line.runs.length) insertAtOffset(runs);
    for (const run of line.runs) {
      let begin = 0,
        unit = 0;
      for (const ch of run.text) {
        if (insertions[index]?.overlap.textPosition === offset) {
          if (begin < unit)
            runs.push({ ...run, text: run.text.slice(begin, unit) });
          begin = unit;
          insertAtOffset(runs);
        }
        unit += ch.length;
        offset++;
      }
      runs.push(begin ? { ...run, text: run.text.slice(begin) } : run);
    }
    line.runs = runs;
    line.text = runs.map((r) => r.text).join("");
  }
  const last = lines.at(-1);
  if (last)
    for (; index < insertions.length; index++) {
      const item = insertions[index];
      if (item) {
        last.runs.push(item);
        last.text += item.text;
      }
    }
  return lines;
}

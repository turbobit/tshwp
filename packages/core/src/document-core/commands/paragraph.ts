import type { Paragraph, TabExtension } from "../../model/section.js";
type Shapes = Paragraph["charShapes"];
function compact(shapes: Shapes, at?: number) {
  const out: Shapes = [];
  for (const item of shapes) {
    const last = out.at(-1);
    if (last?.startPos !== item.startPos) out.push(item);
    else if (at === undefined || at === item.startPos)
      last.charShapeId = item.charShapeId;
  }
  return out;
}
function countTabs(text: string) {
  let n = 0;
  for (const ch of text) if (ch === "\t") n++;
  return n;
}
function streamWidth(ch: string) {
  return ch === "\t" ? 8 : ch.length;
}
/** Single plain paragraph, Unicode scalar coordinates. Does not mutate the source. */
export function replaceParagraphText(
  p: Paragraph,
  offset: number,
  count: number,
  input: string,
) {
  if (/[\r\ud800-\udfff]/u.test(input))
    throw new RangeError("Invalid paragraph input");
  const insert = input
    .replaceAll("\u001e", "\u00a0")
    .replaceAll("\u001f", "\u2007");
  const { unit, left, right, end, i } = plainRange(p, offset, count);
  const startUnit = p.charOffsets[offset] ?? unit;
  const removed = (p.charOffsets[end] ?? unit) - startUnit;
  if (!removed && !insert)
    return { paragraph: p, insertedAt: offset, caret: offset, deleted: 0 };
  const offsets = p.charOffsets.slice(0, offset);
  let added = 0;
  for (const ch of insert) {
    offsets.push(startUnit + added);
    added += streamWidth(ch);
  }
  const caret = offsets.length;
  const delta = added - removed;
  for (let j = end; j < i; j++) offsets.push((p.charOffsets[j] ?? 0) + delta);
  const move = (n: number) =>
    n <= startUnit ? n : Math.max(startUnit, n - removed);
  let shapes = p.charShapes.map((s) => ({ ...s }));
  if (removed) {
    const first = shapes[0];
    if (first && first.startPos > 0 && first.startPos === shapes[1]?.startPos)
      first.startPos = 0;
    shapes = compact(shapes);
    for (const s of shapes) s.startPos = move(s.startPos);
    shapes = compact(shapes, end < i ? startUnit : -1);
  }
  for (const s of shapes)
    if (s.startPos > 0 && s.startPos >= startUnit) s.startPos += added;
  const lines = p.lines.map((line) => {
    const pos = move(line.textStart);
    return {
      ...line,
      textStart: pos > 0 && pos >= startUnit ? pos + added : pos,
    };
  });
  const paragraph: Paragraph = {
    ...p,
    text: p.text.slice(0, left) + insert + p.text.slice(right),
    charOffsets: offsets,
    charShapes: shapes,
    lines,
    charCount: unit + delta + 1,
    needsReflow: true,
  };
  if (p.tabExtended?.length) {
    const tabs = p.tabExtended.slice();
    const at = Math.min(tabs.length, countTabs(p.text.slice(0, left)));
    tabs.splice(at, countTabs(p.text.slice(left, right)));
    const extra = Array.from(
      { length: tabs.length ? countTabs(insert) : 0 },
      (): TabExtension => [0, 0, 0, 0, 0, 0, 9],
    );
    paragraph.tabExtended = tabs.slice(0, at).concat(extra, tabs.slice(at));
  }
  return { paragraph, insertedAt: offset, caret, deleted: end - offset };
}
function plainRange(p: Paragraph, offset: number, count = 0) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > p.charOffsets.length ||
    !Number.isSafeInteger(count) ||
    count < 0
  )
    throw new RangeError("Invalid paragraph range");
  if (
    p.hasControls ||
    p.children.length ||
    p.pictures?.length ||
    p.overlaps?.length ||
    p.tables?.length ||
    p.columns?.length
  )
    throw new Error("Editing anchored controls is unsupported");
  const end = offset + Math.min(count, p.charOffsets.length - offset);
  let i = 0,
    unit = 0,
    left = 0,
    right = 0;
  for (const ch of p.text) {
    if (p.charOffsets[i] !== unit)
      throw new Error("Discontinuous paragraph offsets");
    if (i < offset) left += ch.length;
    if (i < end) right += ch.length;
    unit += streamWidth(ch);
    i++;
  }
  if (
    i !== p.charOffsets.length ||
    (p.charCount !== undefined && p.charCount !== unit + 1)
  )
    throw new Error("Unsupported paragraph stream length");
  return { unit, left, right, end, i };
}
function resetLine(p: Paragraph, continuation = false) {
  const line = p.lines[0];
  const dimensions =
    line && line.lineHeight > 0
      ? line
      : {
          lineHeight: 400,
          textHeight: 400,
          baselineDistance: 320,
          lineSpacing: 0,
          segmentWidth: 0,
          tag: 3 << 17,
        };
  return [
    {
      ...dimensions,
      textStart: 0,
      columnStart: 0,
      verticalPos: continuation ? 0 : (line?.verticalPos ?? 0),
    },
  ];
}

/** Split at a scalar boundary. Both outputs require fresh layout. */
export function splitParagraph(
  p: Paragraph,
  offset: number,
): [Paragraph, Paragraph] {
  const { left, unit } = plainRange(p, offset);
  const pos = p.charOffsets[offset] ?? unit;
  const head: Shapes = [],
    tail: Shapes = [];
  let active = p.charShapes[0]?.charShapeId ?? 0;
  for (const s of p.charShapes) {
    if (s.startPos <= pos) active = s.charShapeId;
    if (s.startPos < pos) head.push({ ...s });
    else tail.push({ startPos: s.startPos - pos, charShapeId: s.charShapeId });
  }
  if (!head.length) head.push({ startPos: 0, charShapeId: active });
  if (!tail.some((s) => s.startPos === 0))
    tail.unshift({ startPos: 0, charShapeId: active });
  const text = p.text.slice(0, left);
  const a: Paragraph = {
    ...p,
    children: [],
    text,
    charCount: pos + 1,
    charOffsets: p.charOffsets.slice(0, offset),
    charShapes: head,
    lines: resetLine(p),
    needsReflow: true,
  };
  const b: Paragraph = {
    text: p.text.slice(left),
    children: [],
    breakFlags: 0,
    paraShapeId: p.paraShapeId,
    styleId: p.styleId,
    charCount: unit - pos + 1,
    charOffsets: p.charOffsets.slice(offset).map((n) => n - pos),
    charShapes: tail,
    lines: resetLine(p, true),
    needsReflow: true,
  };
  if (p.tabExtended) {
    const tabs = countTabs(text);
    a.tabExtended = p.tabExtended.slice(0, tabs).map((t) => [...t]);
    b.tabExtended = p.tabExtended.slice(tabs).map((t) => [...t]);
  }
  return [a, b];
}

function normalizedTabs(p: Paragraph) {
  return Array.from({ length: countTabs(p.text) }, (_, i): TabExtension => {
    const tab = p.tabExtended?.[i];
    return tab ? [...tab] : [0, 0, 0, 0, 0, 0, 9];
  });
}

export function mergeParagraphs(a: Paragraph, b: Paragraph) {
  const pos = plainRange(a, 0).unit;
  const length = plainRange(b, 0).unit;
  if (!length) return { paragraph: a, caret: a.charOffsets.length };
  const shapes = a.charShapes
    .filter((s) => !b.charShapes.length || s.startPos < pos)
    .map((s) => ({ ...s }));
  for (const [i, s] of b.charShapes.entries()) {
    const startPos = pos + (i ? s.startPos : 0);
    const prev = shapes.at(-1);
    if (prev?.startPos === startPos) prev.charShapeId = s.charShapeId;
    else shapes.push({ startPos, charShapeId: s.charShapeId });
  }
  const paragraph: Paragraph = {
    ...a,
    text: a.text + b.text,
    children: [],
    charCount: pos + length + 1,
    charShapes: shapes,
    charOffsets: a.charOffsets.concat(b.charOffsets.map((n) => pos + n)),
    lines: resetLine(a),
    needsReflow: true,
  };
  if (a.tabExtended?.length || b.tabExtended?.length)
    paragraph.tabExtended = normalizedTabs(a).concat(normalizedTabs(b));
  return { paragraph, caret: a.charOffsets.length };
}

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
  if (/[\r\ud800-\udfff]/u.test(input))
    throw new RangeError("Invalid paragraph input");
  const insert = input
    .replaceAll("\u001e", "\u00a0")
    .replaceAll("\u001f", "\u2007");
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

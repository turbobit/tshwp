import type { Paragraph } from "./section.js";
export interface TextRun {
  /** UTF-16 indices into the visible JS string, end excluded. */
  start: number;
  end: number;
  charShapeId: number;
}
/** Map HWP offsets to visible text without splitting surrogate pairs. */
export function textRuns(
  p: Pick<Paragraph, "text" | "charOffsets" | "charShapes">,
): TextRun[] {
  const runs: TextRun[] = [];
  if (!p.text) return runs;
  if (p.charShapes.length < 2)
    return [
      {
        start: 0,
        end: p.text.length,
        charShapeId: p.charShapes[0]?.charShapeId ?? 0,
      },
    ];
  let index = 0,
    offset = 0,
    scalar = 0;
  for (const ch of p.text) {
    const pos = p.charOffsets[scalar++] ?? offset;
    while (
      index + 1 < p.charShapes.length &&
      (p.charShapes[index + 1]?.startPos ?? Infinity) <= pos
    )
      index++;
    const id = p.charShapes[index]?.charShapeId ?? 0;
    const last = runs.at(-1);
    if (last?.charShapeId === id) last.end += ch.length;
    else runs.push({ start: offset, end: offset + ch.length, charShapeId: id });
    offset += ch.length;
  }
  return runs;
}

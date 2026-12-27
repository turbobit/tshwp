import type { Paragraph } from "../../model/section.js";
import type { ParaShape } from "../../model/style.js";
const startForbidden = new Set(
  `)]},.!?;:'"、。…․·‧―ー》」』】）｝〕〉＞≫］﹞〞’”，．！？；：%‰℃°％`,
);
const endForbidden = new Set(`([{《「『【（｛〔〈＜≪［〝‘“$₩£€¥＄￥`);
export function isLineStartForbidden(ch: string) {
  return startForbidden.has(ch);
}
export function isLineEndForbidden(ch: string) {
  return endForbidden.has(ch);
}

type AutoSpacing = Pick<ParaShape, "autoSpaceKrEn" | "autoSpaceKrNum">;
function hangul(ch: string) {
  return (
    ch !== "ㆍ" &&
    /^[가-힣\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\ud7b0-\ud7ff]$/u.test(ch)
  );
}
function enabled(style: AutoSpacing, ch: string) {
  return (
    (style.autoSpaceKrEn && /^[A-Za-z]$/.test(ch)) ||
    (style.autoSpaceKrNum && /^[0-9]$/.test(ch))
  );
}
export function automaticGap(
  style: AutoSpacing,
  a: string,
  b: string,
  offsets: readonly number[],
  right: number,
  hangulSize: (left: boolean) => number,
) {
  const prev = offsets[right - 1],
    next = offsets[right];
  if (
    right <= 0 ||
    (prev !== undefined && next !== undefined && prev + 1 !== next)
  )
    return 0;
  if (enabled(style, b) && hangul(a)) return hangulSize(true) / 4;
  if (enabled(style, a) && hangul(b)) return hangulSize(false) / 4;
  return 0;
}
// Input sizes use the composer's 96 dpi scale. Output is HWPUNIT per visible scalar.
export function paragraphGaps(
  p: Pick<Paragraph, "text" | "charOffsets" | "charShapes">,
  style: AutoSpacing,
  fontSizePx: (id: number) => number | undefined,
) {
  let gaps: number[] = [];
  if (!style.autoSpaceKrEn && !style.autoSpaceKrNum) return gaps;
  let right = 0,
    previous = "";
  let index = 0;
  const sizeAt = (pos: number) => {
    const offset = p.charOffsets[pos] ?? pos;
    while (
      index + 1 < p.charShapes.length &&
      (p.charShapes[index + 1]?.startPos ?? Infinity) <= offset
    )
      index++;
    const size = fontSizePx(p.charShapes[index]?.charShapeId ?? 0);
    return size && size > 0 ? size : 12;
  };
  const hangulSize = (left: boolean) => sizeAt(right - Number(left));
  for (const ch of p.text) {
    const gap = automaticGap(
      style,
      previous,
      ch,
      p.charOffsets,
      right,
      hangulSize,
    );
    previous = ch;
    if (gap > 0) {
      if (!gaps.length)
        gaps = Array<number>(p.charOffsets.length || right).fill(0);
      while (gaps.length < right) gaps.push(0);
      gaps[right] = positiveWidthHu(gap);
    }
    right++;
  }
  if (gaps.length) {
    while (gaps.length < right) gaps.push(0);
    gaps.length = right;
  }
  return gaps;
}

function positiveWidthHu(px: number) {
  const scaled = px * 75;
  const nearest = Math.round(scaled);
  return Math.max(
    0,
    Math.min(
      0x7fffffff,
      Math.abs(scaled - nearest) <= 1e-6 ? nearest : Math.trunc(scaled),
    ),
  );
}

export function lineBreakToleranceHu(boxWidthHu: number) {
  return Math.max(15, Math.min(50, Math.trunc(boxWidthHu / 760)));
}

/** Per-line accumulator. Feed one Unicode scalar at a time, using space advances
 * before letter spacing at 96 dpi. Leading ASCII spaces remain full width. */
export class LineSpaceBudget {
  readonly #percent: number;
  #leading = true;
  #hundredths = 0;
  constructor(percent: number) {
    if (!Number.isInteger(percent) || percent < 0)
      throw new RangeError("Invalid space percentage");
    this.#percent = Math.min(75, percent);
  }
  push(scalar: string, sourceWidthPx: number) {
    if (scalar !== " ") {
      this.#leading = false;
      return;
    }
    if (!Number.isFinite(sourceWidthPx))
      throw new RangeError("Invalid space width");
    if (!this.#leading)
      this.#hundredths = Math.min(
        0x7fffffff * 100,
        this.#hundredths + positiveWidthHu(sourceWidthPx) * this.#percent,
      );
  }
  get savingsHu() {
    return Math.trunc(this.#hundredths / 100);
  }
  /** Returns the next line's scalar offset. A fitting inline object can
   * retain a trailing space even if that space overflows the box. */
  overflowingSpaceCut(
    lineStart: number,
    index: number,
    widthHu: number,
    availableHu: number,
    object?: { endHu: number; savingsHu: number },
  ) {
    if (widthHu - this.savingsHu <= availableHu) return undefined;
    if (!object || object.endHu - object.savingsHu <= availableHu)
      return index + 1;
    return index > lineStart ? index : undefined;
  }
}

import { jamoClusterEnd } from "./jamo.js";
import { detectLangCategory, isLangNeutral } from "../language.js";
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
function autoGapHangul(ch: string) {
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
  if (enabled(style, b) && autoGapHangul(a)) return hangulSize(true) / 4;
  if (enabled(style, a) && autoGapHangul(b)) return hangulSize(false) / 4;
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

export function measuredWidthHu(px: number) {
  if (!Number.isFinite(px)) throw new RangeError("Invalid measured width");
  const scaled = px * 75;
  const nearest = Math.round(scaled);
  return Math.max(
    -0x80000000,
    Math.min(
      0x7fffffff,
      Math.abs(scaled - nearest) <= 1e-6 ? nearest : Math.trunc(scaled),
    ),
  );
}

function positiveWidthHu(px: number) {
  return Math.max(0, measuredWidthHu(px));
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

export interface TokenWrapContext {
  tokenStart: number;
  lineStart: number;
  occupiedHu: number;
  maxFontSizePx: number;
  firstWidthHu: number;
  normalWidthHu: number;
  firstLine: boolean;
  baseWidthPx: number;
  /** Entire token width is unavailable for a detached suffix. */
  partialToken?: boolean;
  pairPrefixPx?: readonly number[];
  gapsHu?: readonly number[];
}
/** Prefix[n] includes only pairs fully contained in [0,n). */
export function boundaryPairHu(
  prefix: readonly number[] | undefined,
  start: number,
  end: number,
) {
  if (!prefix?.length || end <= start + 1) return 0;
  return measuredWidthHu(
    (prefix[end] ?? Number.NaN) - (prefix[start + 1] ?? Number.NaN),
  );
}
const wideFallback =
  /[\u3007\u1100-\u11ff\u3130-\u318f\uac00-\ud7ff\ua960-\ua97f\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u3040-\u30ff\uff00-\uffef]/u;

/** Scalar fallback for a token that failed word-level fitting. The last line
 * stays open for following tokens. Both offsets are absolute scalar indices. */
export function wrapOverflowToken(
  token: string,
  advancesPx: readonly number[],
  context: TokenWrapContext,
) {
  const { tokenStart, maxFontSizePx, firstWidthHu, normalWidthHu } = context;
  let { lineStart, occupiedHu } = context;
  if (
    !Number.isSafeInteger(tokenStart) ||
    !Number.isSafeInteger(lineStart) ||
    lineStart < 0 ||
    lineStart > tokenStart ||
    !Number.isSafeInteger(tokenStart + token.length)
  )
    throw new RangeError("Invalid token position");
  if (
    !Number.isFinite(maxFontSizePx) ||
    maxFontSizePx < 0 ||
    ![firstWidthHu, normalWidthHu, occupiedHu].every(
      (n) => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647,
    )
  )
    throw new RangeError("Invalid line metrics");
  let width = context.firstLine ? firstWidthHu : normalWidthHu;
  const lines: {
    start: number;
    end: number;
    maxFontSizePx: number;
    hasLineBreak: boolean;
  }[] = [];
  const single =
    !context.partialToken &&
    token.length > 0 &&
    token.length === ((token.codePointAt(0) ?? 0) > 0xffff ? 2 : 1);
  let i = 0;
  for (const scalar of token) {
    const at = tokenStart + i;
    const advance = measuredWidthHu(
      advancesPx[i] ??
        (single ? context.baseWidthPx : undefined) ??
        Math.max(maxFontSizePx, 12) * (wideFallback.test(scalar) ? 1 : 0.5),
    );
    const gap = at > lineStart ? (context.gapsHu?.[at] ?? 0) : 0;
    const next = occupiedHu + advance + gap;
    if (!Number.isSafeInteger(next))
      throw new RangeError("Line width exceeds integer precision");
    if (
      next + boundaryPairHu(context.pairPrefixPx, lineStart, at + 1) > width &&
      at > lineStart
    ) {
      lines.push({
        start: lineStart,
        end: at,
        maxFontSizePx,
        hasLineBreak: false,
      });
      lineStart = at;
      occupiedHu = advance;
      width = normalWidthHu;
    } else occupiedHu = next;
    i++;
  }
  return { lines, lineStart, occupiedHu, maxFontSizePx };
}

export interface TextTokenFit {
  occupiedHu: number;
  advanceHu: number;
  availableHu: number;
  savingsHu: number;
  /** Natural width immediately before the separator starting this word. */
  beforeSeparatorHu?: number;
  trailingSpacingPx: number;
  pairAdjustmentHu: number;
  atWrittenLineEnd: boolean;
  fitTerminalInk: boolean;
  allowMetricTolerance: boolean;
}

/** Fit width excludes trailing tracking in the usual case. The pen still moves
 * by advanceHu. Compression never receives extra metric tolerance. */
export function fitTextToken(input: TextTokenFit) {
  const {
    occupiedHu,
    advanceHu,
    availableHu,
    savingsHu,
    beforeSeparatorHu,
    pairAdjustmentHu,
  } = input;
  if (
    ![
      occupiedHu,
      advanceHu,
      availableHu,
      savingsHu,
      beforeSeparatorHu ?? 0,
      pairAdjustmentHu,
    ].every(
      (n) => Number.isInteger(n) && n >= -2147483648 && n <= 2147483647,
    ) ||
    savingsHu < 0
  )
    throw new RangeError("Invalid token widths");
  const trim = measuredWidthHu(input.trailingSpacingPx);
  const tolerance = lineBreakToleranceHu(availableHu);
  const keepTracking =
    input.atWrittenLineEnd &&
    trim < 0 &&
    !input.fitTerminalInk &&
    occupiedHu + advanceHu <= availableHu + tolerance;
  const fitWidthHu = advanceHu - (keepTracking ? 0 : trim) + pairAdjustmentHu;
  const natural = occupiedHu + fitWidthHu;
  const fits =
    natural <= availableHu + (input.allowMetricTolerance ? tolerance : 0) ||
    (natural - savingsHu <= availableHu &&
      (beforeSeparatorHu === undefined || beforeSeparatorHu < availableHu));
  return { fitWidthHu, fits };
}

const whiteSpace = /\p{White_Space}/u;
const latinSymbol = /[\u00a1-\u00ac\u00ae-\u00bf\u2018-\u201f]/u;
function breakHangul(ch: string) {
  return ch === "ㆍ" || autoGapHangul(ch);
}
/** Boundary before a text token, using scalar indices in a paragraph. */
export function canBreakBeforeToken(
  chars: readonly string[],
  start: number,
  lineStart: number,
  koreanBreakUnit: number,
) {
  if (start <= lineStart || start >= chars.length) return false;
  const prev = chars[start - 1],
    ch = chars[start];
  if (!prev || !ch) return false;
  if (prev === "-" && ch === "-") return true;
  const free = !whiteSpace.test(prev) && !isLineEndForbidden(prev);
  const joined = prev === "\u2060" || prev === "\ufeff";
  if (ch === "\ufffc" && free && !joined) return true;
  const slot = detectLangCategory(ch);
  if (
    prev === "\ufffc" &&
    ((slot === 1 && !latinSymbol.test(ch)) || /[0-9]/u.test(ch))
  )
    return true;
  if ((prev === "․" || prev === "∙") && !isLineStartForbidden(ch)) return true;
  if (koreanBreakUnit !== 1 || !free) return false;
  if (
    (slot === 5 || detectLangCategory(prev) === 5) &&
    !whiteSpace.test(ch) &&
    !isLineStartForbidden(ch) &&
    !joined
  )
    return true;
  if (!breakHangul(ch)) return false;
  if (prev === "<") {
    for (let i = start; i < chars.length; i++) {
      const next = chars[i];
      if (next === ">") return false;
      if (next === "\n" || next === "\r" || next === "<") break;
    }
  }
  return true;
}

export function canBreakAfterToken(
  token: readonly string[],
  koreanBreakUnit: number,
) {
  const ch = token[0];
  if (!ch) return false;
  for (let i = 1; i < token.length; i++)
    if (!isLineStartForbidden(token[i] ?? "")) return false;
  if (breakHangul(ch) || /[0-9]/u.test(ch)) return koreanBreakUnit === 1;
  const slot = detectLangCategory(ch);
  return slot === 2 || slot === 3 || /[\u3300-\u33ff\u2024\u2027]/u.test(ch);
}

export interface ParagraphToken {
  kind: "text" | "space" | "tab" | "break" | "hyphen";
  start: number;
  end: number;
}
function latin(ch: string) {
  return detectLangCategory(ch) === 1 && !latinSymbol.test(ch);
}
function latinContinuation(ch: string) {
  return isLangNeutral(ch) || /[\u00a1-\u00bf]/u.test(ch);
}
function ideograph(ch: string) {
  const slot = detectLangCategory(ch);
  return slot === 2 || slot === 3;
}
function variationPair(chars: readonly string[], i: number) {
  return (
    /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{3ffff}]/u.test(
      chars[i] ?? "",
    ) && /[\u{e0100}-\u{e01ef}]/u.test(chars[i + 1] ?? "")
  );
}
// End-exclusive scalar ranges, prior to font measurement and line fitting.
export function tokenizeParagraph(
  chars: readonly string[],
  englishBreakUnit: number,
  koreanBreakUnit: number,
  softHyphenControl = false,
): ParagraphToken[] {
  const tokens: ParagraphToken[] = [];
  let numericEnd = 0;
  const separator = (c: string) =>
    c === " " ||
    c === "\t" ||
    c === "\n" ||
    (softHyphenControl && c === "\u00ad");
  for (let i = 0; i < chars.length; ) {
    const start = i,
      ch = chars[i] ?? "";
    if (separator(ch)) {
      tokens.push({
        kind:
          ch === " "
            ? "space"
            : ch === "\t"
              ? "tab"
              : ch === "\n"
                ? "break"
                : "hyphen",
        start,
        end: ++i,
      });
      continue;
    }
    if (koreanBreakUnit === 1 && i >= numericEnd && /[0-9]/.test(ch)) {
      let end = i + 1;
      while (/[0-9]/.test(chars[end] ?? "")) end++;
      const next = chars[end];
      if (
        next &&
        isLineStartForbidden(next) &&
        !latin(next) &&
        !latinContinuation(next)
      )
        numericEnd = end;
    }
    if (breakHangul(ch) || ideograph(ch) || i < numericEnd) {
      if (koreanBreakUnit === 0 && breakHangul(ch)) {
        i++;
        while (i < chars.length) {
          const c = chars[i] ?? "";
          if (
            separator(c) ||
            c === "\ufffc" ||
            (!breakHangul(c) && latin(c)) ||
            ideograph(c)
          )
            break;
          i++;
        }
      } else i = variationPair(chars, i) ? i + 2 : jamoClusterEnd(chars, i);
      while (isLineStartForbidden(chars[i] ?? "")) i++;
    } else if (latin(ch) && englishBreakUnit <= 1) {
      i++;
      while (i < chars.length) {
        const c = chars[i] ?? "";
        if (separator(c) || (!latin(c) && !latinContinuation(c))) break;
        i++;
        if (englishBreakUnit === 1 && c === "-") break;
      }
    } else i++;
    tokens.push({ kind: "text", start, end: i });
  }
  return tokens;
}

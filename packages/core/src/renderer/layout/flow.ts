import {
  boundaryPairHu,
  isLineStartForbidden,
  canBreakBeforeToken,
  canBreakAfterToken,
  fitTextToken,
  LineSpaceBudget,
  measuredWidthHu,
  tokenizeParagraph,
  wrapOverflowToken,
  type ParagraphToken,
} from "./line-breaking.js";

import { findNextTabStop } from "./measurement.js";
export interface FlowMetrics {
  widthPx: number;
  maxFontSizePx: number;
  advancesPx?: readonly number[];
  condenseBasePx?: number;
}
export interface FlowOptions {
  widthPx: number;
  englishBreakUnit: number;
  koreanBreakUnit: number;
  condensePercent?: number;
  indentPx?: number;
  defaultTabWidthPx?: number;
  gapsHu?: readonly number[];
  pairPrefixPx?: readonly number[];
}
export interface FilledLine {
  start: number;
  end: number;
  maxFontSizePx: number;
  hasLineBreak: boolean;
}

// Plain, single-interval paragraphs. Font measurement is supplied by the caller.
// Do not infer tab stops or inline-object dimensions from the character stream.
export function fillTextLines(
  text: string,
  options: FlowOptions,
  measure: (token: Readonly<ParagraphToken>, index: number) => FlowMetrics,
): FilledLine[] {
  const {
    widthPx,
    englishBreakUnit,
    koreanBreakUnit,
    condensePercent = 0,
    indentPx = 0,
  } = options;
  if (!(widthPx > 0) || !Number.isFinite(indentPx))
    throw new RangeError("Invalid paragraph dimensions");
  const tab = options.defaultTabWidthPx ?? 0;
  if (text.includes("\t") && (!Number.isFinite(tab) || tab <= 0))
    throw new RangeError("Tab stops require a positive grid width");
  function nextTab(pen: number) {
    const stop = (offset: number) =>
      measuredWidthHu(
        findNextTabStop((pen + offset) / 75, [], tab, false, 0, 0).position,
      );
    const target = stop(0);
    return target > pen ? target : stop(0.5);
  }
  const firstWidthHu = measuredWidthHu(
    indentPx > 0 ? Math.max(1, widthPx - indentPx) : widthPx,
  );
  const normalWidthHu = measuredWidthHu(
    indentPx < 0 ? Math.max(1, widthPx + indentPx) : widthPx,
  );
  const chars = Array.from(text);
  const gaps = options.gapsHu ?? [];
  if (
    gaps.length &&
    (gaps.length !== chars.length ||
      gaps.some((g) => !Number.isInteger(g) || g < 0))
  )
    throw new RangeError("Invalid scalar gaps");
  const tokens = tokenizeParagraph(chars, englishBreakUnit, koreanBreakUnit);
  const lines: FilledLine[] = [];
  const metrics: FlowMetrics[] = [];
  function read(token: ParagraphToken, i: number) {
    metrics[i] ??= measure(token, i);
    const metric = metrics[i];
    if (!Number.isFinite(metric.maxFontSizePx) || metric.maxFontSizePx < 0)
      throw new RangeError("Invalid font size");
    return metric;
  }
  // A forbidden tail attached to an oversized ASCII run is retried with
  // its preceding scalar, then alone if that would leave an empty line.
  function detachedTail(index: number) {
    const token = tokens[index];
    if (token?.kind !== "text") return;
    let tail = token.end;
    while (
      tail > token.start + 1 &&
      isLineStartForbidden(chars[tail - 1] ?? "")
    )
      tail--;
    if (tail === token.end) return;
    let run = 0;
    for (let j = index + 1; j < tokens.length; j++) {
      const next = tokens[j];
      if (next?.kind !== "text") break;
      for (let k = next.start; k < next.end; k++)
        if (!/[!-~]/.test(chars[k] ?? "")) return;
      run += measuredWidthHu(read(next, j).widthPx);
      if (run > normalWidthHu) return tail - 1 > start ? tail - 1 : tail;
    }
  }
  let start = 0,
    occupied = 0,
    size = 0,
    width = firstWidthHu;
  let cut: number | undefined,
    cutSize = 0,
    before: number | undefined;
  let leading = true,
    budget = new LineSpaceBudget(condensePercent);
  function finish(
    end: number,
    next: number,
    hasLineBreak = false,
    maxFontSizePx = size,
  ) {
    lines.push({ start, end, maxFontSizePx, hasLineBreak });
    start = next;
    width = normalWidthHu;
    occupied = size = 0;
    cut = before = undefined;
    leading = true;
    budget = new LineSpaceBudget(condensePercent);
  }
  let beforeCut = 0;
  let cutWidth = 0,
    cutIndex = -1;
  function remember(index: number, end: number, advance = 0) {
    cutIndex = index;
    beforeCut = occupied + (tokens[index]?.kind === "text" ? advance : 0);
    cutWidth = occupied + advance;
    cut = end;
    cutSize = size;
  }
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token) break;
    const { kind, end } = token;
    const at = Math.max(start, token.start);
    if (kind === "break") {
      finish(end, end, true);
      continue;
    }
    const metric = read(token, i);
    if (kind === "tab") {
      before = undefined;
      const target = nextTab(occupied);
      size = Math.max(size, metric.maxFontSizePx);
      if (target > width && start < at) {
        const carry = cut === undefined ? 0 : occupied - beforeCut;
        const retainedSize = cut === undefined ? metric.maxFontSizePx : size;
        finish(cut ?? at, cut ?? at, false, cut === undefined ? size : cutSize);
        size = retainedSize;
        occupied = nextTab(carry);
      } else {
        remember(i, at, target - occupied);
        occupied = target;
      }
      leading = false;
      budget.push("\t", 0);
      continue;
    }
    const base = measuredWidthHu(metric.widthPx);
    let advanceHu =
      base + (kind === "text" && at > start ? (gaps[at] ?? 0) : 0);
    if (kind === "space") {
      size = Math.max(size, metric.maxFontSizePx);
      budget.push(" ", metric.condenseBasePx ?? metric.widthPx);
      const overflow = budget.overflowingSpaceCut(
        start,
        at,
        occupied + advanceHu,
        width,
      );
      if (overflow !== undefined) {
        const attached =
          at > start && !/\p{White_Space}/u.test(chars[at - 1] ?? "");
        let next = i + 1;
        if (attached) while (tokens[next]?.kind === "space") next++;
        const separator =
          next > i + 1 &&
          tokens[next]?.kind === "text" &&
          !/[\p{Cc}\ufffc]/u.test(chars[at - 1] ?? "");
        if (!separator) {
          let last = end;
          const extra = tokens[i + 1];
          if (attached && extra?.kind === "space") {
            last = extra.end;
            size = Math.max(size, read(extra, ++i).maxFontSizePx);
          }
          finish(last, last);
          if (last === chars.length) return lines;
          continue;
        }
      }
      remember(i, at, advanceHu);
      if (!leading) before ??= occupied;
      occupied += advanceHu;
      continue;
    }
    if (canBreakBeforeToken(chars, at, start, koreanBreakUnit))
      remember(i - 1, at);
    size = Math.max(size, metric.maxFontSizePx);
    const fits = () =>
      fitTextToken({
        occupiedHu: occupied,
        advanceHu,
        availableHu: width,
        savingsHu: budget.savingsHu,
        ...(before === undefined ? {} : { beforeSeparatorHu: before }),
        trailingSpacingPx: 0,
        pairAdjustmentHu: boundaryPairHu(options.pairPrefixPx, start, end),
        atWrittenLineEnd: false,
        fitTerminalInk: false,
        allowMetricTolerance: true,
      }).fits;
    let accepted = at === token.start && fits();
    if (!accepted && at > start && cut !== undefined) {
      const tail = detachedTail(cutIndex);
      if (tail !== undefined && tail > start) {
        finish(tail, tail, false, cutSize);
        i = cutIndex - 1;
        continue;
      }
      let next = cut;
      while (chars[next] === " ") next++;
      const carry = occupied - cutWidth;
      finish(cut, next, false, cutSize);
      size = metric.maxFontSizePx;
      // Carry text after the last legal break without counting discarded separators.
      occupied = carry - (next < at ? (gaps[next] ?? 0) : 0);
      if (at === next) advanceHu = base;
      accepted = fits();
    } else if (
      accepted &&
      canBreakAfterToken(chars.slice(at, end), koreanBreakUnit)
    )
      remember(i, end, advanceHu);
    if (accepted) occupied += advanceHu;
    else {
      const wrapped = wrapOverflowToken(
        chars.slice(at, end).join(""),
        (at === token.start
          ? metric.advancesPx
          : metric.advancesPx?.slice(at - token.start)) ?? [],
        {
          tokenStart: at,
          lineStart: start,
          occupiedHu: occupied,
          maxFontSizePx: size,
          firstWidthHu,
          normalWidthHu,
          firstLine: lines.length === 0,
          baseWidthPx: metric.widthPx,
          partialToken: at > token.start,
          gapsHu: gaps,
          pairPrefixPx: options.pairPrefixPx ?? [],
        },
      );
      for (const line of wrapped.lines) lines.push(line);
      if (lines.length) width = normalWidthHu;
      start = wrapped.lineStart;
      occupied = wrapped.occupiedHu;
      budget = new LineSpaceBudget(condensePercent);
      cut = undefined;
    }
    leading = false;
    budget.push(chars[at] ?? "", 0);
    before = undefined;
  }
  finish(chars.length, chars.length);
  return lines;
}

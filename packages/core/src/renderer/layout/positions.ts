import type { TabLeaderStyle } from "./measurement.js";
import { findNextTabStop, rightLeaderStop } from "./measurement.js";
import { isUnspecifiedTab } from "../../model/section.js";
import { hwpUnitToPx } from "./page.js";

export interface PositionStyle extends TabLeaderStyle {
  autoLeftTabPosition?: number;
  rightTabBlockWidthOverride?: number;
}

/** One advance per Unicode scalar. Cluster continuation slots have zero advance.
 * Glyph measurement and contextual shaping are supplied by the caller. */
export function positionMeasuredText(
  text: string,
  advances: readonly number[],
  style: PositionStyle,
): number[] {
  return positionScalars(Array.from(text), advances, style);
}
export function positionScalars(
  chars: readonly string[],
  advances: readonly number[],
  style: PositionStyle,
): number[] {
  if (chars.length !== advances.length)
    throw new RangeError("Expected one advance per scalar");
  const lastTab = chars.lastIndexOf("\t");
  const tabWidth =
    style.defaultTabWidth > 0 ? style.defaultTabWidth : style.fontSize * 4;
  const lineX = style.lineXOffset;
  const positions = [0];
  let ordinal = 0,
    x = 0;
  const stop = () =>
    findNextTabStop(
      lineX + x,
      style.tabStops,
      tabWidth,
      style.autoTabRight,
      style.availableWidth,
      style.textStartOffset,
    );
  function place(i: number) {
    const ext = style.inlineTabs[ordinal++];
    if (
      style.autoLeftTabPosition !== undefined &&
      style.autoLeftTabPosition > lineX + x
    )
      return style.autoLeftTabPosition - lineX;
    const last = i === lastTab;
    let content = i + 1;
    while (chars[content] === " ") content++;
    const width = (start: number) => {
      let w = 0;
      for (let j = start; j < chars.length && chars[j] !== "\t"; j++)
        w += advances[j] ?? 0;
      return w;
    };
    const override = style.rightTabBlockWidthOverride;
    if (!ext || isUnspecifiedTab(ext)) {
      if (!style.tabStops.length && !style.autoTabRight) {
        return tabWidth > 0
          ? Math.max(
              x,
              (Math.floor((lineX + x) / tabWidth) + 1) * tabWidth - lineX,
            )
          : x;
      }
      const tab = stop(),
        target = tab.position - lineX;
      if (tab.tabType === 1) {
        const segment =
          last && override !== undefined
            ? override
            : width(tab.fillType ? i + 1 : content);
        return Math.max(x, target - segment);
      }
      return Math.max(x, target - (tab.tabType === 2 ? width(i + 1) / 2 : 0));
    }
    const kind = ext[2] >>> 8,
      fill = ext[2] & 255;
    const target = x + hwpUnitToPx(ext[0]);
    const right = (segment: number) => {
      const stored = ext[0] + ext[1] * 65536;
      if (kind === 2 && stored > 0) return x + hwpUnitToPx(stored);
      const tab = stop();
      return tab.tabType === 1
        ? Math.max(x, tab.position - lineX - segment)
        : Math.max(x, target);
    };
    if (
      style.autoTabRight &&
      last &&
      style.availableWidth > 0 &&
      kind !== 1 &&
      kind !== 4
    )
      return right(override ?? width(content));
    if (kind === 0 && last) {
      const tab = rightLeaderStop(
        style.tabStops,
        chars,
        i + 1,
        override !== undefined,
      );
      if (tab === null) return target;
      if (tab)
        return Number.isFinite(tab.position)
          ? Math.max(x, tab.position - lineX - (override ?? width(i + 1)))
          : target;
    }
    if (ext[2] === 1) return Math.max(x, target - width(content));
    if (ext[2] === 2) return Math.max(x, target - width(i + 1) / 2);
    if (kind === 2) {
      if (fill && content < chars.length) return right(width(i + 1));
      if (!fill && !last) return target;
      const edge =
        style.availableWidth > 0 ? style.availableWidth - lineX : Infinity;
      return Math.max(x, edge - width(content));
    }
    return target;
  }
  for (let i = 0; i < chars.length; i++) {
    x = chars[i] === "\t" ? place(i) : x + (advances[i] ?? 0);
    positions.push(x);
  }
  return positions;
}

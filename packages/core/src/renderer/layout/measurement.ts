import type { TabExtension } from "../../model/section.js";
import type { TabDef } from "../../model/style.js";
import { hwpUnitToPx } from "./page.js";
export function resolveTabStops(def: TabDef, dpi = 96): TabStop[] {
  return def.tabs.map((t) => ({
    position: hwpUnitToPx(t.position | 0, dpi) / 2,
    tabType: t.tabType,
    fillType: t.fillType,
  }));
}
/** Device advance at the 96 dpi composition scale. Ratio and spacing are fractions. */
export function hancomDeviceAdvancePx(
  emFraction: number,
  fontSize: number,
  ratio: number,
  spacingFraction: number,
  isSpace: boolean,
) {
  if (fontSize <= 0 || emFraction <= 0) return 0;
  const eps = 1e-6;
  const ppem = Math.floor((fontSize * 75) / 4 + eps);
  const normal = Math.abs(ratio - 1) <= eps;
  let units: number;
  if (isSpace) {
    const base = Math.floor(emFraction * ppem + eps);
    units = normal ? base : Math.floor(base * ratio + 0.5 + eps);
  } else
    units = normal
      ? Math.floor(emFraction * ppem + 0.5 + eps)
      : Math.floor(emFraction * ppem * ratio + eps);
  const spacing = spacingFraction * units;
  return (
    ((units + Math.sign(spacing) * Math.floor(Math.abs(spacing) + 0.5 + eps)) *
      4) /
    75
  );
}
export function glyphLetterSpacing(
  letterSpacingPx: number,
  glyphBasePx: number,
  fontSize: number,
) {
  return fontSize <= 0
    ? letterSpacingPx
    : letterSpacingPx * (glyphBasePx / fontSize);
}
export interface TabStop {
  /** Pixels from the column origin. */
  position: number;
  tabType: number;
  fillType: number;
}
export function findNextTabStop(
  absX: number,
  stops: readonly TabStop[],
  defaultTabWidth: number,
  autoTabRight: boolean,
  availableWidth: number,
  textStartOffset: number,
): TabStop {
  const edge = textStartOffset + availableWidth;
  for (const stop of stops) {
    const limit = stop.tabType === 1 ? edge : availableWidth;
    const position =
      availableWidth > 0 ? Math.min(stop.position, limit) : stop.position;
    if (position > absX + 0.5) return { ...stop, position };
  }
  if (autoTabRight && availableWidth > 0 && edge > absX + 0.5)
    return { position: edge, tabType: 1, fillType: 0 };
  const width = defaultTabWidth > 0 ? defaultTabWidth : 48;
  return {
    position: (Math.floor(absX / width) + 1) * width,
    tabType: 0,
    fillType: 0,
  };
}
export interface TabLeaderStyle {
  fontSize: number;
  lineXOffset: number;
  textStartOffset: number;
  availableWidth: number;
  defaultTabWidth: number;
  autoTabRight: boolean;
  tabStops: readonly TabStop[];
  inlineTabs: readonly TabExtension[];
}
export interface TabLeader {
  startX: number;
  endX: number;
  fillType: number;
}
/** Undefined for ordinary text, null for a page number without a right leader. */
export function rightLeaderStop(
  stops: readonly TabStop[],
  chars: readonly string[],
  start: number,
  hasOverride = false,
) {
  if (!hasOverride) {
    let digit = false;
    for (let i = start; i < chars.length; i++) {
      const ch = chars[i] ?? "";
      if (ch === "\t") return undefined;
      if (/^\p{White_Space}$/u.test(ch)) continue;
      if (!/^[0-9]$/.test(ch)) return undefined;
      digit = true;
    }
    if (!digit) return undefined;
  }
  for (let i = stops.length - 1; i >= 0; i--) {
    const tab = stops[i];
    if (tab?.tabType === 1 && tab.fillType) return tab;
  }
  return null;
}
// Positions are scalar boundaries relative to the start of the run, in pixels.
export function extractTabLeaders(
  text: string,
  positions: readonly number[],
  style: TabLeaderStyle,
  extensions: readonly TabExtension[] = [],
): TabLeader[] {
  const leaders: TabLeader[] = [];
  if (!text.includes("\t")) return leaders;
  const chars = Array.from(text);
  const lastTab = chars.lastIndexOf("\t");
  const pageFill = extensions.length
    ? 0
    : rightLeaderStop(style.tabStops, chars, lastTab + 1)?.fillType;
  const gap = style.fontSize * 0.25;
  let ordinal = 0;
  for (const ch of chars) if (ch === "\t") ordinal++;
  // Walking backwards shares the next non-space position across adjacent tabs.
  let nextContent = Infinity,
    followingEnd = Infinity;
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i];
    if (ch !== "\t") {
      if (ch !== undefined && !/^\p{White_Space}$/u.test(ch))
        nextContent = positions[i] ?? nextContent;
      continue;
    }
    ordinal--;
    const tab = style.inlineTabs[ordinal];
    const extended = extensions[ordinal];
    if (tab && tab[2] === 0x0100 && (tab[0] !== 0 || tab[1] !== 0)) continue;
    const before = positions[i],
      after = positions[i + 1];
    if (before === undefined || after === undefined || after <= before + 1)
      continue;
    const fillType =
      (extended?.[2] ?? 0) & 255 ||
      (i === lastTab && pageFill) ||
      findNextTabStop(
        style.lineXOffset + before,
        style.tabStops,
        style.defaultTabWidth,
        style.autoTabRight,
        style.availableWidth,
        style.textStartOffset,
      ).fillType;
    if (!fillType) continue;
    const startX = Math.min(before + gap, after);
    const endX = Math.max(
      startX,
      Math.min(after - gap, nextContent - gap, followingEnd),
    );
    followingEnd = Math.min(followingEnd, endX);
    leaders.push({ startX, endX, fillType });
  }
  return leaders.reverse();
}

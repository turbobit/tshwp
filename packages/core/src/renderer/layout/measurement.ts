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

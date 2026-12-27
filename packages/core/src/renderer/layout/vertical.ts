import type { ParaShape } from "../../model/style.js";
import { hwpUnitToPx } from "./page.js";

export function paragraphMarginHu(stored: number, baseSizeHu: number) {
  if (!Number.isInteger(stored) || !Number.isFinite(baseSizeHu))
    throw new RangeError("Invalid paragraph margin");
  return stored % 2 ? ((stored - 1) / 2) * (baseSizeHu / 200) : stored / 2;
}
function roundHu(px: number) {
  const raw = (px * 7200) / 96;
  if (!Number.isFinite(raw)) throw new RangeError("Invalid vertical metric");
  return raw < 0 ? -Math.round(-raw) : Math.round(raw);
}
// Ordinary line segments at 96 dpi. Frame rows and inline objects resolve
// heights separately in the composer.
export function textRowMetrics(
  fontSizePx: number,
  style: Pick<ParaShape, "lineSpacingType" | "lineSpacing">,
) {
  if (!(fontSizePx > 0) || !Number.isFinite(style.lineSpacing))
    throw new RangeError("Invalid line metrics");
  const height = roundHu(fontSizePx);
  const baseline = Math.round(height * 0.85);
  let spacing = 0;
  if (style.lineSpacingType === "Percent") {
    if (style.lineSpacing >= 0) {
      const raw = (height * (style.lineSpacing - 100)) / 100;
      spacing = Math.floor(Math.abs(raw) / 4 + 0.5) * 4 * Math.sign(raw);
    }
  } else {
    const distance = roundHu(hwpUnitToPx(style.lineSpacing) / 2);
    spacing =
      style.lineSpacingType === "SpaceOnly"
        ? distance
        : Math.max(0, distance - height);
  }
  return { height, baseline, spacing: spacing || 0 };
}

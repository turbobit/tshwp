export type ScriptContract = "legacy" | "hangul2024" | "noteReference";
// The saved position is a percentage of the unscaled size. Positive y goes down.
export function scriptDrawMetrics(
  contract: ScriptContract,
  baseSize: number,
  baseline: number,
  superscript: boolean,
  subscript: boolean,
  fontPosition = 0,
) {
  const y = baseline + (baseSize * fontPosition) / 100;
  if (!superscript && !subscript) return { fontSize: baseSize, baseline: y };
  const { scale, rise, drop } = profiles[contract];
  return {
    fontSize: baseSize * scale,
    baseline: y + baseSize * (superscript ? -rise : drop),
  };
}
const profiles = {
  legacy: { scale: 0.7, rise: 0.3, drop: 0.15 },
  hangul2024: { scale: 0.64, rise: 0.44, drop: 0.12 },
  noteReference: { scale: 0.75, rise: 0.21, drop: 0 },
};
export interface MeasurementStyle {
  contract: ScriptContract;
  fontSize: number;
  ratio: number;
  defaultTabWidth: number;
  superscript: boolean;
  subscript: boolean;
  fontSpaceEm?: number;
  inheritedHalfSpaceEm?: boolean;
  layoutHalfSpaceEm?: number;
  resolvedFontSize?: boolean;
  printInkFontSize?: number;
}
// Tabs keep the body grid. Only explicitly selected font spaces shrink with desktop scripts.
export function measurementParams(
  style: MeasurementStyle,
  regenerated: boolean,
) {
  const base =
    style.printInkFontSize ??
    (style.resolvedFontSize || style.fontSize > 0 ? style.fontSize : 12);
  const { fontSize } = scriptDrawMetrics(
    style.contract,
    base,
    0,
    style.superscript,
    style.subscript,
  );
  const desktop =
    style.contract === "hangul2024" && (style.superscript || style.subscript);
  const explicit = style.fontSpaceEm !== undefined;
  let spaceFontSize = fontSize;
  if (
    (regenerated || desktop) &&
    !(desktop && explicit && !style.inheritedHalfSpaceEm)
  ) {
    spaceFontSize =
      !explicit && style.layoutHalfSpaceEm !== undefined
        ? base * 2 * style.layoutHalfSpaceEm
        : base;
  }
  return {
    fontSize,
    spaceFontSize,
    ratio: style.ratio > 0 ? style.ratio : 1,
    tabWidth: style.defaultTabWidth > 0 ? style.defaultTabWidth : base * 4,
  };
}

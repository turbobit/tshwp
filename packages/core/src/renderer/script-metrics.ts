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

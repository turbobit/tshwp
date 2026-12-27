import { positionScalars, type PositionStyle } from "./positions.js";

const initial = /^[\u1100-\u115f\ua960-\ua97f]$/u;
const medial = /^[\u1160-\u11a7\ud7b0-\ud7c6]$/u;
const final = /^[\u11a8-\u11ff\ud7cb-\ud7fb]$/u;
export type ClusterMeasure = (
  text: string,
  scalarIndex: number,
  isolatedJamoMark: boolean,
) => number;

// Match the HWP composition contract, including archaic Jamo. Preserve scalar
// slots so caret and stored line indices do not change after shaping.
export function measureClusterAdvances(
  text: string,
  measure: ClusterMeasure,
): number[] {
  return measureScalars(Array.from(text), measure);
}
export function jamoClusterEnd(chars: readonly string[], start: number) {
  let i = start + 1;
  if (initial.test(chars[start] ?? "") && medial.test(chars[i] ?? "")) {
    i++;
    if (final.test(chars[i] ?? "")) i++;
  }
  return i;
}
function measureScalars(chars: readonly string[], measure: ClusterMeasure) {
  const advances = Array<number>(chars.length).fill(0);
  for (let i = 0; i < chars.length; ) {
    const first = chars[i] ?? "";
    const start = i++;
    if (first === "\t") continue;
    i = jamoClusterEnd(chars, start);
    const single = i === start + 1;
    const cluster = single
      ? first
      : first +
        (chars[start + 1] ?? "") +
        (i - start === 3 ? (chars[start + 2] ?? "") : "");
    const width = measure(
      cluster,
      start,
      single && (medial.test(first) || final.test(first)),
    );
    if (!Number.isFinite(width))
      throw new RangeError("Invalid measured advance");
    advances[start] = width;
  }
  return advances;
}
export function computeCharPositions(
  text: string,
  style: PositionStyle,
  measure: ClusterMeasure,
) {
  const chars = Array.from(text);
  return positionScalars(chars, measureScalars(chars, measure), style);
}

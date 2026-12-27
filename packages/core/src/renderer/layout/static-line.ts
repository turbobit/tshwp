import type { CharShape } from "../../model/style.js";
import { paragraphTextRuns, type ComposedTextLine } from "./lines.js";
import type { Paragraph } from "../../model/section.js";
import { fillTextLines, type FlowOptions } from "./flow.js";
import { paragraphGaps, wrapOverflowToken } from "./line-breaking.js";
import type { FontMetrics } from "../fonts/sfnt.js";
import { resolveFontMetrics } from "../language.js";
import {
  measurementParams,
  scriptDrawMetrics,
  type ScriptContract,
} from "../script-metrics.js";
import { hancomDeviceAdvancePx } from "./measurement.js";
import { positionScalars, type PositionStyle } from "./positions.js";
import { hwpUnitToPx } from "./page.js";
export interface StaticFace {
  family: string;
  metrics: FontMetrics;
}
export type FaceResolver = (
  shape: CharShape,
  language: number,
) => readonly StaticFace[];
export interface PositionedGlyph {
  scalar: number;
  text: string;
  family: string;
  glyphId: number;
  x: number;
  baseline: number;
  fontSize: number;
  ratio: number;
  advance: number;
  shape: CharShape;
}
export class MissingGlyphError extends Error {
  constructor(
    public readonly codePoint: number,
    public readonly scalar: number,
  ) {
    super(
      "Missing glyph U+" +
        codePoint.toString(16).toUpperCase() +
        " at scalar " +
        scalar,
    );
  }
}
export interface StaticLineOptions {
  shapes: readonly CharShape[];
  faces: FaceResolver;
  contract?: ScriptContract;
  halfSpace?: boolean;
  gaps?: readonly number[];
  tabs?: Partial<PositionStyle>;
}
export interface PositionedLine {
  glyphs: PositionedGlyph[];
  positions: number[];
  width: number;
}
// Static nominal glyph advances, without contextual substitutions or kerning.
// Positions are relative to the line origin. The caller supplies the baseline.
export function positionStaticLine(
  line: Pick<ComposedTextLine, "runs" | "charStart" | "segmentWidth">,
  options: StaticLineOptions,
): PositionedLine {
  const chars: string[] = [],
    advances: number[] = [],
    glyphs: PositionedGlyph[] = [];
  const contract = options.contract ?? "hangul2024";
  let firstSize: number | undefined;
  for (const run of line.runs) {
    if (run.overlap) throw new Error("Overlap requires composite glyph layout");
    const shape = options.shapes[run.charShapeId];
    if (!shape)
      throw new RangeError("Missing character shape " + run.charShapeId);
    const faces = options.faces(shape, run.language);
    const style = resolveFontMetrics(shape, run.language);
    firstSize ??= style.fontSize;
    const draw = scriptDrawMetrics(
      contract,
      style.fontSize,
      0,
      shape.superscript,
      shape.subscript,
      style.fontPosition,
    );
    const spaceEm = shape.useFontSpace
      ? faces[0]?.metrics.glyph(32)?.advanceEm
      : undefined;
    const params = measurementParams(
      {
        ...style,
        contract,
        defaultTabWidth: 0,
        resolvedFontSize: true,
        superscript: shape.superscript,
        subscript: shape.subscript,
        ...(spaceEm ? { fontSpaceEm: spaceEm } : {}),
      },
      false,
    );
    for (const ch of run.text) {
      const i = chars.length;
      chars.push(ch);
      if (ch === "\t") {
        advances.push(0);
        continue;
      }
      const code = ch.codePointAt(0) ?? 0;
      const space = code === 32 || code === 160;
      const size = space ? params.spaceFontSize : params.fontSize;
      const gap = i ? hwpUnitToPx(options.gaps?.[line.charStart + i] ?? 0) : 0;
      for (const face of faces) {
        const metric = face.metrics.glyph(code);
        if (!metric) continue;
        const advance = hancomDeviceAdvancePx(
          space && options.halfSpace && !shape.useFontSpace
            ? 0.5
            : metric.advanceEm,
          size,
          params.ratio,
          size > 0 ? style.letterSpacing / size : 0,
          space,
        );
        glyphs.push({
          scalar: i,
          text: ch,
          family: face.family,
          glyphId: metric.glyphId,
          x: gap,
          baseline: draw.baseline,
          fontSize: draw.fontSize,
          ratio: params.ratio,
          advance,
          shape,
        });
        advances.push(gap + advance);
        break;
      }
      if (advances.length === i)
        throw new MissingGlyphError(code, line.charStart + i);
    }
  }
  const positions = positionScalars(chars, advances, {
    fontSize: firstSize ?? 12,
    defaultTabWidth: 0,
    lineXOffset: 0,
    textStartOffset: 0,
    availableWidth: hwpUnitToPx(line.segmentWidth),
    tabStops: [],
    inlineTabs: [],
    autoTabRight: false,
    ...options.tabs,
  });
  for (const pos of positions)
    if (!Number.isFinite(pos)) throw new RangeError("Non-finite line position");
  for (const g of glyphs) g.x += positions[g.scalar] ?? 0;
  return { glyphs, positions, width: positions.at(-1) ?? 0 };
}

/** Measured scalar fallback for a plain paragraph consisting of one overflowing
 * word. Does not replace stored vertical metrics or clear needsReflow. */
export function layoutOverflowWord(
  p: Paragraph,
  options: StaticLineOptions,
  firstWidthHu: number,
  normalWidthHu = firstWidthHu,
) {
  if (!p.text || /[\s\p{Cc}\p{Cs}]/u.test(p.text))
    throw new RangeError("Expected one nonempty word");
  const runs = paragraphTextRuns(p);
  const measured = positionStaticLine(
    { runs, charStart: 0, segmentWidth: firstWidthHu },
    options,
  );
  const advances: number[] = [];
  let maxFontSizePx = 0;
  for (const glyph of measured.glyphs) {
    advances.push(glyph.advance);
    maxFontSizePx = Math.max(maxFontSizePx, glyph.fontSize);
  }
  const result = wrapOverflowToken(p.text, advances, {
    tokenStart: 0,
    lineStart: 0,
    occupiedHu: 0,
    maxFontSizePx,
    firstWidthHu,
    normalWidthHu,
    firstLine: true,
    baseWidthPx: measured.width,
    gapsHu: options.gaps ?? [],
  });
  return positionRows(p, measured, options, [
    ...result.lines,
    { start: result.lineStart, end: advances.length },
  ]);
}

// Natural advances only. This stage does not justify lines, allocate vertical
// positions, or replace a document's stored line segments.
export function layoutStaticParagraph(
  p: Paragraph,
  options: StaticLineOptions,
  flow: Pick<
    FlowOptions,
    "widthPx" | "englishBreakUnit" | "koreanBreakUnit" | "indentPx"
  > & { autoSpaceKrEn?: boolean; autoSpaceKrNum?: boolean },
) {
  if (!p.text || /[\p{Cc}\p{Cs}]/u.test(p.text))
    throw new RangeError("Expected nonempty plain text without controls");
  const gaps =
    options.gaps ??
    paragraphGaps(
      p,
      {
        autoSpaceKrEn: flow.autoSpaceKrEn ?? false,
        autoSpaceKrNum: flow.autoSpaceKrNum ?? false,
      },
      (id) => hwpUnitToPx(options.shapes[id]?.baseSize ?? 0),
    );
  const measured = positionStaticLine(
    {
      runs: paragraphTextRuns(p),
      charStart: 0,
      segmentWidth: flow.widthPx * 75,
    },
    options,
  );
  const lines = fillTextLines(
    p.text,
    {
      widthPx: flow.widthPx,
      englishBreakUnit: flow.englishBreakUnit,
      koreanBreakUnit: flow.koreanBreakUnit,
      indentPx: flow.indentPx ?? 0,
      gapsHu: gaps,
    },
    ({ start, end }) => {
      const advancesPx: number[] = [];
      let widthPx = 0,
        maxFontSizePx = 0;
      for (let i = start; i < end; i++) {
        const glyph = measured.glyphs[i];
        if (!glyph || glyph.scalar !== i)
          throw new RangeError("Missing scalar glyph");
        widthPx += glyph.advance;
        maxFontSizePx = Math.max(maxFontSizePx, glyph.fontSize);
        advancesPx.push(glyph.advance);
      }
      return { widthPx, maxFontSizePx, advancesPx };
    },
  );
  return positionRows(p, measured, { ...options, gaps }, lines);
}
function positionRows(
  p: Paragraph,
  measured: PositionedLine,
  options: StaticLineOptions,
  lines: readonly { start: number; end: number }[],
) {
  const rows: {
    start: number;
    end: number;
    textStart: number;
    line: PositionedLine;
  }[] = [];
  function emit(start: number, end: number) {
    const textStart = p.charOffsets[start];
    if (textStart === undefined)
      throw new RangeError("Missing stream position");
    const glyphs = measured.glyphs.slice(start, end);
    const positions = [0];
    let width = 0;
    for (const [index, glyph] of glyphs.entries()) {
      glyph.scalar = index;
      if (index) width += hwpUnitToPx(options.gaps?.[start + index] ?? 0);
      glyph.x = width;
      width += glyph.advance;
      positions.push(width);
    }
    rows.push({ start, end, textStart, line: { glyphs, positions, width } });
  }
  for (const line of lines) emit(line.start, line.end);
  return rows;
}

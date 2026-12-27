import type { CharShape } from "../../model/style.js";
import { paragraphTextRuns, type ComposedTextLine } from "./lines.js";
import { isUnspecifiedTab, type Paragraph } from "../../model/section.js";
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
  kernBefore?: number;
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
  /** Advance reserved by a separator consumed at a soft line break. */
  separatorWidth?: number;
  /** Extra width of the render run beyond the final visible edge. */
  paintOverhang?: number;
  glyphs: PositionedGlyph[];
  positions: number[];
  width: number;
}
// Static glyph advances, with optional Latin pair positioning per face and style.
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
    let previousFace: FontMetrics | undefined;
    for (const ch of run.text) {
      const i = chars.length;
      chars.push(ch);
      if (ch === "\t" || ch === "\n") {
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
        const previous = glyphs.at(-1);
        let kernBefore = 0;
        if (
          shape.kerning &&
          previousFace === face.metrics &&
          previous &&
          previous.scalar + 1 === i &&
          /^[A-Za-z]$/.test(previous.text) &&
          /^[A-Za-z]$/.test(ch)
        ) {
          kernBefore =
            (face.metrics.latinPairEm?.(previous.glyphId, metric.glyphId) ??
              0) *
            size *
            params.ratio;
          if (kernBefore) advances[i - 1] = (advances[i - 1] ?? 0) + kernBefore;
        }
        previousFace = face.metrics;
        glyphs.push({
          ...(kernBefore ? { kernBefore } : {}),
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

function pairPrefix(line: PositionedLine) {
  if (!line.glyphs.some((g) => g.kernBefore)) return [];
  const prefix = [0];
  let total = 0;
  for (const glyph of line.glyphs) {
    while (prefix.length <= glyph.scalar) prefix.push(total);
    total += glyph.kernBefore ?? 0;
    prefix.push(total);
  }
  while (prefix.length < line.positions.length) prefix.push(total);
  return prefix;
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
    pairPrefixPx: pairPrefix(measured),
  });
  return positionRows(p, measured.glyphs, options, [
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
  if (!p.text || /(?![\n\t])[\p{Cc}\p{Cs}]/u.test(p.text))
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
  const tabWidth = options.tabs?.defaultTabWidth ?? hwpUnitToPx(4000);
  if (
    p.text.includes("\t") &&
    (options.tabs?.tabStops?.length ||
      options.tabs?.autoTabRight ||
      p.tabExtended?.some((ext) => !isUnspecifiedTab(ext)))
  )
    throw new Error("Custom tab stops require stored line layout");
  // A tab or hard break consumes a scalar slot without a drawable glyph.
  const scalars: (PositionedGlyph | undefined)[] =
    measured.glyphs.length === p.charOffsets.length
      ? measured.glyphs
      : new Array(p.charOffsets.length);
  if (scalars !== measured.glyphs)
    for (const g of measured.glyphs) scalars[g.scalar] = g;
  const lines = fillTextLines(
    p.text,
    {
      widthPx: flow.widthPx,
      defaultTabWidthPx: tabWidth,
      englishBreakUnit: flow.englishBreakUnit,
      koreanBreakUnit: flow.koreanBreakUnit,
      indentPx: flow.indentPx ?? 0,
      gapsHu: gaps,
      pairPrefixPx: pairPrefix(measured),
    },
    ({ start, end, kind }) => {
      if (kind === "tab")
        return {
          widthPx: 0,
          maxFontSizePx:
            scalars[start - 1]?.fontSize ?? scalars[end]?.fontSize ?? 0,
        };
      const advancesPx: number[] = [];
      let widthPx = 0,
        maxFontSizePx = 0;
      for (let i = start; i < end; i++) {
        const glyph = scalars[i];
        if (!glyph || glyph.scalar !== i)
          throw new RangeError("Missing scalar glyph");
        widthPx += glyph.advance;
        maxFontSizePx = Math.max(maxFontSizePx, glyph.fontSize);
        advancesPx.push(glyph.advance);
      }
      return { widthPx, maxFontSizePx, advancesPx };
    },
  );
  return positionRows(p, scalars, { ...options, gaps }, lines, tabWidth);
}
function positionRows(
  p: Paragraph,
  scalars: readonly (PositionedGlyph | undefined)[],
  options: StaticLineOptions,
  lines: readonly { start: number; end: number; hasLineBreak?: boolean }[],
  tabWidth = 0,
) {
  const rows: {
    start: number;
    end: number;
    textStart: number;
    hasLineBreak: boolean;
    line: PositionedLine;
  }[] = [];
  function emit(start: number, end: number, hasLineBreak: boolean) {
    const textStart =
      p.charOffsets[start] ??
      (start === scalars.length && p.text.endsWith("\n")
        ? (p.charOffsets[start - 1] ?? 0) + 1
        : undefined);
    if (textStart === undefined)
      throw new RangeError("Missing stream position");
    const glyphs: PositionedGlyph[] = [];
    const positions = [0];
    let width = 0;
    for (let k = start; k < end; k++) {
      const index = k - start;
      const glyph = scalars[k];
      if (!glyph) {
        if (!(hasLineBreak && k === end - 1))
          width = (Math.floor(width / tabWidth) + 1) * tabWidth;
        positions.push(width);
        continue;
      }
      glyphs.push(glyph);
      glyph.scalar = index;
      if (!index) delete glyph.kernBefore;
      if (index) {
        width += glyph.kernBefore ?? 0;
        positions[index] = width;
        width += hwpUnitToPx(options.gaps?.[start + index] ?? 0);
      }
      glyph.x = width;
      width += glyph.advance;
      positions.push(width);
    }
    rows.push({
      start,
      end,
      textStart,
      hasLineBreak,
      line: { glyphs, positions, width },
    });
  }
  for (const [index, row] of lines.entries()) {
    emit(row.start, row.end, row.hasLineBreak ?? false);
    const next = lines[index + 1]?.start ?? row.end;
    let separator = 0;
    for (let i = row.end; i < next; i++) {
      const glyph = scalars[i];
      if (glyph?.text === " ") separator += glyph.advance;
    }
    const result = rows.at(-1);
    if (result && separator) result.line.separatorWidth = separator;
  }
  return rows;
}

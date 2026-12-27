import type { ParaShape } from "../../model/style.js";
import type { PositionedLine } from "./static-line.js";

/** Distribute space on a freshly composed text line. Keep glyph advances
 * intrinsic for SVG textLength and Canvas scaling. Only origins and caret
 * positions move. Logical trailing spaces remain beyond the visible edge. */
export function justifyTextLine(
  line: PositionedLine,
  alignment: ParaShape["alignment"],
  available: number,
  last: boolean,
) {
  if (
    alignment !== "Distribute" &&
    alignment !== "Split" &&
    alignment !== "Justify"
  )
    return;
  const { glyphs, positions } = line;
  let end = glyphs.length,
    first = 0;
  while (end && glyphs[end - 1]?.text === " ") end--;
  if (alignment !== "Distribute")
    while (first < end && glyphs[first]?.text === " ") first++;
  const slots = end - first - 1;
  if (slots <= 0) return;
  const visible = positions[end];
  if (visible === undefined) throw new RangeError("Missing line boundary");
  const slack = available - visible;
  if (alignment === "Justify" && last && slack >= 0) return;
  let spaces = 0,
    smallest = Infinity;
  if (alignment !== "Distribute") {
    for (let i = first; i < end; i++) {
      const g = glyphs[i];
      if (g?.text === " ") {
        spaces++;
        smallest = Math.min(smallest, g.advance);
      }
    }
  }
  let word = 0,
    letter = 0;
  if (spaces) {
    word = Math.max(
      slack / spaces,
      -smallest * (alignment === "Justify" ? 0.2 : 0.5),
    );
    if (slack < 0 && alignment === "Justify")
      letter = Math.min(0, (slack - word * spaces) / slots);
  } else {
    if (alignment === "Split" && slack > 0) return;
    const bodyWidth = visible - (positions[first] ?? 0);
    letter = Math.max(slack / slots, (-0.5 * bodyWidth) / (slots + 1));
  }
  let shift = 0;
  for (let i = first; i < glyphs.length; i++) {
    const glyph = glyphs[i];
    if (!glyph) throw new RangeError("Missing line glyph");
    glyph.x += shift;
    if (i < end - 1) shift += letter + (glyph.text === " " ? word : 0);
    positions[i + 1] = (positions[i + 1] ?? 0) + shift;
  }
  line.width += shift;
  // Distributed text runs include tracking on the terminal advance and
  // trailing blanks, even though neither affects the last visible origin.
  if (letter > 0 && alignment === "Distribute")
    line.paintOverhang = letter * (1 + glyphs.length - end);
}

/** Position ink and carets together, returning the remaining origin offset. */
export function alignTextLine(
  line: PositionedLine,
  alignment: ParaShape["alignment"],
  width: number,
  last: boolean,
  forced: boolean,
) {
  if (
    (!forced || alignment === "Distribute") &&
    line.positions.length === line.glyphs.length + 1
  )
    justifyTextLine(line, alignment, width, last);
  const spare = Math.max(0, width - line.width);
  if (alignment === "Right") return spare;
  if (
    alignment === "Center" ||
    (alignment === "Distribute" && line.glyphs.length === 1)
  )
    return spare / 2;
  return 0;
}

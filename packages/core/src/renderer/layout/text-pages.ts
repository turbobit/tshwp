import type { TextSection } from "../../model/section.js";
import type { CharShape, ParaShape, TabDef } from "../../model/style.js";
import {
  positionStaticLine,
  type FaceResolver,
  type PositionedLine,
} from "./static-line.js";
import { composeTextLines } from "./lines.js";
import { pageLayout, hwpUnitToPx } from "./page.js";
import { paragraphGaps } from "./line-breaking.js";
import { resolveTabStops } from "./measurement.js";
export interface TextPageLine {
  cell?: number;
  cellParagraph?: number;
  section: number;
  paragraph: number;
  start: number;
  x: number;
  y: number;
  line: PositionedLine;
}
export interface TextPage {
  body: ReturnType<typeof pageLayout>["body"];
  width: number;
  height: number;
  lines: TextPageLine[];
}
interface TextModel {
  sections: readonly TextSection[];
  metadata: {
    charShapes: readonly CharShape[];
    paraShapes: readonly ParaShape[];
    tabDefs: readonly TabDef[];
  };
}
/** Text-only projection of single-column stored lines, in CSS px at 96 dpi.
 * Does not regenerate missing line boxes or render embedded objects. */
export function layoutStoredTextPages(
  model: TextModel,
  faces: FaceResolver,
): TextPage[] {
  const pages: TextPage[] = [];
  const { charShapes, paraShapes, tabDefs } = model.metadata;
  for (const [section, s] of model.sections.entries()) {
    let previous = -1;
    function nextPage() {
      const layout = pageLayout(s.pageDef, pages.length + 1);
      const page: TextPage = {
        body: layout.body,
        width: layout.width,
        height: layout.height,
        lines: [],
      };
      pages.push(page);
      previous = -1;
      return { page, body: layout.body };
    }
    let current = nextPage();
    for (const [paragraph, p] of s.paragraphs.entries()) {
      if (
        p.columns?.some((c) => c.columnCount > 1) ||
        p.tables?.length ||
        p.pictures?.length ||
        p.children.length ||
        p.overlaps?.length
      )
        throw new Error("Composite paragraph requires object or column layout");
      if (p.needsReflow || !p.lines.length)
        throw new Error("Paragraph requires reflow");
      const style = paraShapes[p.paraShapeId];
      const tab = style && tabDefs[style.tabDefId];
      const gaps = style
        ? paragraphGaps(p, style, (id) =>
            hwpUnitToPx(charShapes[id]?.baseSize ?? 0),
          )
        : [];
      const lines = composeTextLines(p);
      let tabIndex = 0;
      for (const [i, row] of lines.entries()) {
        const stored =
          row.sourceLine === undefined ? undefined : p.lines[row.sourceLine];
        if (!stored) throw new Error("Missing stored line position");
        if (i && lines[i - 1]?.sourceLine === row.sourceLine)
          throw new Error("Hard break requires reflow");
        const top = stored.verticalPos;
        if (
          previous >= 0 &&
          ((i === 0 && (p.breakFlags & 12) !== 0) || top < previous)
        )
          current = nextPage();
        previous = top;
        const first = tabIndex;
        for (const ch of row.text) if (ch === "\t") tabIndex++;
        const width = hwpUnitToPx(row.segmentWidth);
        const line = positionStaticLine(row, {
          faces,
          shapes: charShapes,
          gaps,
          halfSpace: true,
          tabs: {
            tabStops: tab ? resolveTabStops(tab) : [],
            autoTabRight: tab?.autoTabRight ?? false,
            inlineTabs: p.tabExtended?.slice(first, tabIndex) ?? [],
          },
        });
        const remaining = Math.max(0, width - line.width);
        const align = style?.alignment;
        const dx =
          align === "Right"
            ? remaining
            : align === "Center"
              ? remaining / 2
              : 0;
        const x = current.body.x + hwpUnitToPx(row.columnStart) + dx;
        const y = current.body.y + hwpUnitToPx(top + row.baselineDistance);
        current.page.lines.push({
          section,
          paragraph,
          start: row.charStart,
          x,
          y,
          line,
        });
      }
    }
  }
  return pages;
}

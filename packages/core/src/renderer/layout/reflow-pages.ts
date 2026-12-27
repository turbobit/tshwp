import type { Paragraph, TextSection } from "../../model/section.js";
import {
  layoutBaseSize,
  ParaShape,
  type Style,
  type CharShape,
  type TabDef,
} from "../../model/style.js";
import { pageLayout, hwpUnitToPx } from "./page.js";
import { paragraphMarginHu, textRowMetrics } from "./vertical.js";
import { layoutStaticParagraph, type FaceResolver } from "./static-line.js";
import { justifyTextLine } from "./justification.js";
import { layoutTableGrid } from "./table-grid.js";
import type { TextPage } from "./text-pages.js";

interface FlowModel {
  sections: readonly TextSection[];
  metadata: {
    charShapes: readonly CharShape[];
    paraShapes: readonly ParaShape[];
    styles?: readonly Style[];
    tabDefs?: readonly TabDef[];
  };
}
export interface EditedSection {
  section: number;
  snapshot(): Paragraph[];
}

/** Natural-width preview of single-column text and standalone inline table text. Recompose the
 * entire section after edits because later page breaks can move. Never write
 * projected coordinates back as stored HWP line segments. */
export function layoutReflowedTextPages(
  model: FlowModel,
  faces: FaceResolver,
  editor?: EditedSection,
): TextPage[] {
  if (
    editor &&
    (!Number.isInteger(editor.section) || !model.sections[editor.section])
  )
    throw new RangeError("Unknown edited section");
  const { charShapes, paraShapes, styles } = model.metadata;
  const defaultId = styles?.[0]?.charShapeId;
  const base =
    layoutBaseSize(
      defaultId === undefined ? 1000 : (charShapes[defaultId]?.baseSize ?? 0),
    ) || 1000;
  const margin = (value: number) => paragraphMarginHu(value, base);
  const pages: TextPage[] = [];
  const fallback = new ParaShape();
  fallback.lineSpacing = 160;
  function plainRows(p: Paragraph, available: number) {
    if (
      p.hasControls ||
      p.columns?.length ||
      p.children.length ||
      p.tables?.length ||
      p.pictures?.length ||
      p.overlaps?.length
    )
      throw new Error("Plain text reflow requires object-free paragraphs");
    const style = paraShapes[p.paraShapeId] ?? fallback;
    if (style.headType !== "None")
      throw new Error("Unsupported paragraph decoration");

    const left = margin(style.marginLeft),
      right = margin(style.marginRight),
      indent = margin(style.indent);
    const widthPx = available - hwpUnitToPx(left + right);
    if (widthPx <= 0)
      throw new RangeError("Paragraph margins exceed page body");
    const tab = model.metadata.tabDefs?.[style.tabDefId];
    if (
      p.text.includes("\t") &&
      (tab?.tabs.length || tab?.autoTabLeft || tab?.autoTabRight)
    )
      throw new Error("Custom tab stops require stored line layout");
    const rows = p.text
      ? layoutStaticParagraph(
          p,
          { shapes: charShapes, faces, halfSpace: true },
          {
            widthPx,
            indentPx: hwpUnitToPx(indent),
            englishBreakUnit: style.englishBreakUnit,
            koreanBreakUnit: style.koreanBreakUnit,
            autoSpaceKrEn: style.autoSpaceKrEn,
            autoSpaceKrNum: style.autoSpaceKrNum,
          },
        )
      : [
          {
            start: 0,
            hasLineBreak: false,
            line: { glyphs: [], positions: [0], width: 0 },
          },
        ];

    return rows.map(({ start, line, hasLineBreak }, i) => {
      let size = 0;
      for (const glyph of line.glyphs)
        size = Math.max(
          size,
          hwpUnitToPx(layoutBaseSize(glyph.shape.baseSize)),
        );
      if (!size)
        size = hwpUnitToPx(
          layoutBaseSize(
            charShapes[p.charShapes[0]?.charShapeId ?? 0]?.baseSize ?? 0,
          ) || base,
        );
      const { height, baseline, spacing } = textRowMetrics(size, style);

      const inset = hwpUnitToPx(Math.max(0, i === 0 ? indent : -indent));
      if (
        (!hasLineBreak || style.alignment === "Distribute") &&
        line.positions.length === line.glyphs.length + 1
      )
        justifyTextLine(
          line,
          style.alignment,
          widthPx - inset,
          i === rows.length - 1,
        );
      const spare = Math.max(0, widthPx - inset - line.width);
      const align =
        style.alignment === "Right"
          ? spare
          : style.alignment === "Center" ||
              (style.alignment === "Distribute" && line.glyphs.length === 1)
            ? spare / 2
            : 0;

      return {
        start,
        line,
        x: hwpUnitToPx(left) + inset + align,
        height,
        baseline,
        spacing,
      };
    });
  }
  function measureCell(paragraphs: Paragraph[], width: number) {
    const lines = [];
    let y = 0,
      lastSpacing = 0;
    for (const [cellParagraph, child] of paragraphs.entries()) {
      const style = paraShapes[child.paraShapeId] ?? fallback;
      y += margin(style.spacingBefore);
      for (const { start, line, x, height, baseline, spacing } of plainRows(
        child,
        width,
      )) {
        lines.push({
          cellParagraph,
          start,
          line,
          x,
          y: hwpUnitToPx(y + baseline),
        });
        y += height + spacing;
        lastSpacing = spacing;
      }
      y += margin(style.spacingAfter);
    }
    return { lines, height: hwpUnitToPx(y - lastSpacing) };
  }
  for (const [section, s] of model.sections.entries()) {
    function nextPage() {
      const { width, height, body } = pageLayout(s.pageDef, pages.length + 1);
      const result: TextPage = { width, height, body, lines: [] };
      pages.push(result);
      return result;
    }
    let page = nextPage(),
      top = 0;
    const paragraphs =
      editor?.section === section ? editor.snapshot() : s.paragraphs;
    for (const [paragraph, p] of paragraphs.entries()) {
      const style = paraShapes[p.paraShapeId] ?? fallback;
      if (p.breakFlags & 12 && page.lines.length) {
        page = nextPage();
        top = 0;
      }

      top += margin(style.spacingBefore);
      const table = p.tables?.[0];
      if (
        table?.treatAsChar &&
        p.tables?.length === 1 &&
        !p.text &&
        !p.columns?.length &&
        !p.overlaps?.length &&
        !p.pictures?.length &&
        p.charCount === 9 &&
        table.anchorOffset === 0 &&
        table.cells.length &&
        table.cells.reduce((count, c) => count + c.paragraphs.length, 0) ===
          p.children.length
      ) {
        const measured: ReturnType<typeof measureCell>[] = [];
        const grid = layoutTableGrid(table, [], (index, width) => {
          const cell = table.cells[index];
          if (!cell || !cell.paragraphs.length)
            throw new Error("Missing table cell text");
          const result = measureCell(cell.paragraphs, width);
          measured[index] = result;
          return result.height;
        });
        const outer = table.outerMargin;
        const left =
          margin(style.marginLeft) +
          Math.max(0, margin(style.indent)) +
          outer.left;
        const spare =
          page.body.width -
          hwpUnitToPx(left + margin(style.marginRight) + outer.right) -
          grid.width;
        const height = Math.round(grid.height * 75) + outer.top + outer.bottom;
        if (spare < -1e-9 || height > Math.round(page.body.height * 75))
          throw new Error("Inline table requires wrapping or fragmentation");
        if (
          page.lines.length &&
          top + height > Math.round(page.body.height * 75)
        ) {
          page = nextPage();
          top = 0;
        }
        const originX =
          page.body.x +
          hwpUnitToPx(left) +
          (style.alignment === "Right"
            ? spare
            : style.alignment === "Center"
              ? spare / 2
              : 0);
        const originY = page.body.y + hwpUnitToPx(top + outer.top);
        for (const [cell, { body }] of grid.frames.entries()) {
          const content = measured[cell];
          if (!content) throw new Error("Missing cell layout");
          const align = table.cells[cell]?.verticalAlign;
          const extra = Math.max(0, body.height - content.height);
          const dy =
            align === "Bottom" ? extra : align === "Center" ? extra / 2 : 0;
          for (const row of content.lines)
            page.lines.push({
              ...row,
              section,
              paragraph,
              cell,
              x: originX + body.x + row.x,
              y: originY + body.y + dy + row.y,
            });
        }
        const size =
          layoutBaseSize(
            charShapes[p.charShapes[0]?.charShapeId ?? 0]?.baseSize ?? 0,
          ) || base;
        top += height + textRowMetrics(hwpUnitToPx(size), style).spacing;
      } else {
        for (const { start, line, x, height, baseline, spacing } of plainRows(
          paragraph === 0 && p.hwpxTextSetup
            ? { ...p, hasControls: false, columns: [] }
            : p,
          page.body.width,
        )) {
          if (
            page.lines.length &&
            top + height > Math.round(page.body.height * 75)
          ) {
            page = nextPage();
            top = 0;
          }

          page.lines.push({
            section,
            paragraph,
            start,
            x: page.body.x + x,
            y: page.body.y + hwpUnitToPx(top + baseline),
            line,
          });
          top += height + spacing;
        }
      }
      top += margin(style.spacingAfter);
    }
  }
  return pages;
}

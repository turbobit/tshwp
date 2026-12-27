import type { Paragraph, TextSection } from "../../model/section.js";
import {
  layoutBaseSize,
  ParaShape,
  type Style,
  type CharShape,
} from "../../model/style.js";
import { pageLayout, hwpUnitToPx } from "./page.js";
import { paragraphMarginHu, textRowMetrics } from "./vertical.js";
import { layoutStaticParagraph, type FaceResolver } from "./static-line.js";
import type { TextPage } from "./text-pages.js";

interface FlowModel {
  sections: readonly TextSection[];
  metadata: {
    charShapes: readonly CharShape[];
    paraShapes: readonly ParaShape[];
    styles?: readonly Style[];
  };
}
export interface EditedSection {
  section: number;
  snapshot(): Paragraph[];
}

/** Natural-width preview of ordinary single-column paragraphs. Recompose the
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
      if (
        style.headType !== "None" ||
        style.alignment === "Split" ||
        style.alignment === "Distribute"
      )
        throw new Error("Unsupported paragraph decoration or distribution");
      if (p.breakFlags & 12 && page.lines.length) {
        page = nextPage();
        top = 0;
      }
      const left = margin(style.marginLeft),
        right = margin(style.marginRight),
        indent = margin(style.indent);
      const widthPx = page.body.width - hwpUnitToPx(left + right);
      if (widthPx <= 0)
        throw new RangeError("Paragraph margins exceed page body");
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
        : [{ start: 0, line: { glyphs: [], positions: [0], width: 0 } }];
      top += margin(style.spacingBefore);
      for (const [i, { start, line }] of rows.entries()) {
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
        if (
          page.lines.length &&
          top + height > Math.round(page.body.height * 75)
        ) {
          page = nextPage();
          top = 0;
        }
        const inset = hwpUnitToPx(Math.max(0, i === 0 ? indent : -indent));
        const spare = Math.max(0, widthPx - inset - line.width);
        const align =
          style.alignment === "Right"
            ? spare
            : style.alignment === "Center"
              ? spare / 2
              : 0;
        page.lines.push({
          section,
          paragraph,
          start,
          x: page.body.x + hwpUnitToPx(left) + inset + align,
          y: page.body.y + hwpUnitToPx(top + baseline),
          line,
        });
        top += height + spacing;
      }
      top += margin(style.spacingAfter);
    }
  }
  return pages;
}

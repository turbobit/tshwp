import {
  readDocumentText,
  paragraphsInOrder,
  readingProjection,
  resolveFontMetrics,
  scriptDrawMetrics,
  declaredFont,
  paragraphGaps,
  hwpUnitToPx,
  layoutBaseSize,
} from "@tshwp/core";
import type { Paragraph } from "@tshwp/core";
import type { TextStyle, Action, Row, Result, CellLocation } from "./messages";
const send = (reply: Result) => self.postMessage(reply);
const rows: Row[] = [];
let editable: string[] | null = null;
const size = 80;
let start = 0,
  sectionCount = 0,
  format = "";
let last: { term: string; row: number; offset: number } | null = null;
function display(notice = "") {
  send({
    type: "content",
    format,
    sectionCount,
    rows: rows.slice(start, start + size),
    start,
    total: rows.length,
    notice,
    match: last
      ? { row: last.row - start, offset: last.offset, length: last.term.length }
      : null,
  });
}
function search(term: string) {
  if (!term) {
    last = null;
    display();
    return;
  }
  const previous = last?.term === term ? last : null;
  const first = previous?.row ?? start;
  for (let j = 0; j <= rows.length && rows.length; j++) {
    const index = (first + j) % rows.length;
    const offset =
      rows[index]?.text.indexOf(
        term,
        j === 0 && previous ? previous.offset + term.length : 0,
      ) ?? -1;
    if (offset < 0) continue;
    last = { row: index, offset, term };
    start = Math.floor(index / size) * size;
    display(
      j + first >= rows.length ? "처음부터 다시 찾았습니다" : "찾았습니다",
    );
    return;
  }
  last = null;
  display("검색 결과가 없습니다");
}
self.onmessage = async ({ data }: MessageEvent<Action>) => {
  try {
    if (data.type === "open") {
      const doc = readDocumentText(
        new Uint8Array(await data.file.arrayBuffer()),
      );
      sectionCount = doc.sections.length;
      format = doc.format.toUpperCase();
      const body = doc.sections[0]?.paragraphs;
      editable =
        doc.format === "hwpx" &&
        sectionCount === 1 &&
        body?.length &&
        body.every(
          (p) =>
            !p.children.length &&
            !p.tables?.length &&
            !p.pictures?.length &&
            !p.overlaps?.length &&
            p.charShapes.length <= 1 &&
            !/[\r\n]/.test(p.text),
        )
          ? body.map((p) => p.text)
          : null;
      const styles = doc.metadata.charShapes.map(
        ({
          baseSize,
          bold,
          italic,
          textColor,
          shadeColor,
          underlineType,
          strikethrough,
        }) => ({
          baseSize: layoutBaseSize(baseSize),
          bold,
          italic,
          textColor,
          shadeColor,
          underlineType,
          strikethrough,
        }),
      );
      const fontSize = (id: number) => hwpUnitToPx(styles[id]?.baseSize ?? 0);
      const cache = new Map<number, TextStyle>();
      function resolveStyle(id: number, lang: number) {
        const key = id * 7 + lang;
        const cached = cache.get(key);
        if (cached) return cached;
        const c = doc.metadata.charShapes[id],
          style = styles[id];
        if (!c || !style) return undefined;
        const face = declaredFont(doc.metadata.fontFaces, c, lang);
        const families = [
          face?.name,
          face?.defaultName,
          face?.substFont?.face,
        ].filter((s): s is string => !!s);
        const metrics = resolveFontMetrics(c, lang);
        const draw = scriptDrawMetrics(
          "hangul2024",
          metrics.fontSize,
          0,
          c.superscript,
          c.subscript,
          metrics.fontPosition,
        );
        const value = {
          ...style,
          families,
          spacing: c.spacings[lang] ?? 0,
          fontSize: draw.fontSize,
          baseline: draw.baseline,
        };
        cache.set(key, value);
        return value;
      }
      const locations = new WeakMap<Paragraph, CellLocation>();
      let table = 0;
      for (const [i, s] of doc.sections.entries())
        for (const p of paragraphsInOrder(s)) {
          if (p.tables)
            for (const t of p.tables) {
              table++;
              for (const [cell, c] of t.cells.entries()) {
                const location = {
                  parent: rows.length,
                  table,
                  cell,
                  rows: t.rowCount,
                  cols: t.colCount,
                  row: c.row,
                  col: c.col,
                  rowSpan: c.rowSpan,
                  colSpan: c.colSpan,
                  header: c.isHeader,
                };
                for (const child of c.paragraphs)
                  locations.set(child, location);
              }
            }
          const shape = doc.metadata.paraShapes[p.paraShapeId];
          const gaps =
            shape && (shape.autoSpaceKrEn || shape.autoSpaceKrNum)
              ? paragraphGaps(p, shape, fontSize)
              : undefined;
          const { text, runs } = readingProjection(p, gaps);
          rows.push({
            location: locations.get(p),
            text,
            section: i + 1,
            alignment: shape?.alignment,
            runs: runs.map(
              ({ start, end, charShapeId, language, leadingGap }) => ({
                leadingGap,
                start,
                end,
                style: resolveStyle(charShapeId, language),
              }),
            ),
          });
        }
      display();
    } else if (data.type === "edit") {
      send({ type: "edit", paragraphs: editable });
    } else if (data.type === "move") {
      const next = start + data.delta * size;
      if (next >= 0 && next < rows.length) {
        start = next;
        last = null;
        display();
      }
    } else search(data.term);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    send({
      type: "error",
      message: /protected|encrypted|ViewText/i.test(reason)
        ? "보호된 문서는 아직 열 수 없습니다."
        : /budget|exceeds/.test(reason)
          ? "압축을 푼 데이터가 문서 열기 허용 크기를 초과했습니다."
          : "문서를 읽지 못했습니다. 파일이 손상되지 않았는지, HWP 5 또는 HWPX 형식인지 확인하세요.",
    });
  }
};

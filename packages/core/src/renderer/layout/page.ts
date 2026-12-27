import { type PageDef, layoutPaperSize, pageAreas } from "../../model/page.js";
export const HWPUNIT_PER_INCH = 7200;
export function hwpUnitToPx(n: number, dpi = 96) {
  return (n * dpi) / HWPUNIT_PER_INCH;
}
/** Physical page regions before column and footnote allocation. */
export function pageLayout(page: PageDef, pageNumber = 1, dpi = 96) {
  if (!Number.isFinite(dpi) || dpi <= 0) throw new RangeError("Invalid DPI");
  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 0 ||
    pageNumber > 0xffffffff
  )
    throw new RangeError("Invalid page number");
  const { width, height } = layoutPaperSize(page);
  const areas = pageAreas(page, pageNumber);
  const scale = dpi / HWPUNIT_PER_INCH;
  const rect = (r: typeof areas.body) => ({
    x: r.left * scale,
    y: r.top * scale,
    width: (r.right - r.left) * scale,
    height: (r.bottom - r.top) * scale,
  });
  return {
    width: hwpUnitToPx(width, dpi),
    height: hwpUnitToPx(height, dpi),
    header: rect(areas.header),
    body: rect(areas.body),
    footer: rect(areas.footer),
  };
}
export function columnAreas(
  page: PageDef,
  c: import("../../model/page.js").ColumnDef,
  pageNumber = 1,
  dpi = 96,
) {
  const body = pageLayout(page, pageNumber, dpi).body;
  const count = Math.max(c.columnCount, 1);
  if (!Number.isInteger(count) || count > 65535)
    throw new RangeError("Invalid column count");
  if (count === 1) return [body];
  const result: (typeof body)[] = [];
  if (!c.sameWidth && c.widths.length >= count) {
    let total = 0,
      x = body.x;
    if (c.proportionalWidths) {
      for (const values of [c.widths, c.gaps])
        for (const n of values) total += n & 65535;
    }
    const scale = total > 0 ? body.width / total : 1;
    const size = (n: number) =>
      c.proportionalWidths ? (n & 65535) * scale : hwpUnitToPx(n, dpi);
    for (let i = 0; i < count; i++) {
      const width = size(c.widths[i] ?? 0);
      result.push({ ...body, x, width });
      x += width + size(c.gaps[i] ?? 0);
    }
  } else {
    const spacing = hwpUnitToPx(c.spacing, dpi);
    const width = (body.width - spacing * (count - 1)) / count;
    for (let i = 0; i < count; i++)
      result.push({ ...body, x: body.x + (width + spacing) * i, width });
  }
  if (
    c.direction === "RightToLeft" ||
    (c.direction === "Mirror" && pageNumber !== 0 && pageNumber % 2 === 0)
  )
    result.reverse();
  return result;
}

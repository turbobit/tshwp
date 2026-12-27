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

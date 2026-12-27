import { effectivePadding, type Table } from "../../model/section.js";
import { hwpUnitToPx } from "./page.js";

interface Span {
  start: number;
  count: number;
  size: number;
}
function sum(values: readonly number[], s: Span) {
  let total = 0;
  for (let i = s.start; i < s.start + s.count; i++) total += values[i] ?? 0;
  return total;
}
// The cell's declared width includes the inter-column gutters.
function columnWidths(count: number, spans: Span[]) {
  const widths = Array<number>(count).fill(0);
  const merged = new Map<number, Span>();
  for (const span of spans) {
    if (span.count === 1)
      widths[span.start] = Math.max(widths[span.start] ?? 0, span.size);
    else {
      const key = span.start * 65536 + span.count;
      if ((merged.get(key)?.size ?? -Infinity) < span.size)
        merged.set(key, span);
    }
  }
  const ordered = Array.from(merged.values()).sort((a, b) => a.count - b.count);
  // Each successful pass resolves at least one previously unknown column.
  function distribute(span: Span, single: boolean) {
    const missing: number[] = [];
    for (let i = span.start; i < span.start + span.count; i++)
      if (!widths[i]) missing.push(i);
    if (!missing.length || (single && missing.length !== 1)) return false;
    const size = (span.size - sum(widths, span)) / missing.length;
    if (size <= 0) return false;
    for (const col of missing) widths[col] = size;
    return true;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const span of ordered) if (distribute(span, true)) changed = true;
  }
  for (const span of ordered) distribute(span, false);
  for (const span of ordered) {
    const deficit = span.size - sum(widths, span);
    const last = span.start + span.count - 1;
    if (deficit > 0.5) widths[last] = (widths[last] ?? 0) + deficit;
  }
  return widths.map((w) => (w > 0 ? w : hwpUnitToPx(1800)));
}
function offsets(sizes: readonly number[], gap: number) {
  let cursor = 0;
  const result = [0];
  for (const size of sizes) {
    cursor += size + gap;
    result.push(cursor);
  }
  return result;
}
function checkDimension(value: number) {
  if (!Number.isInteger(value) || value <= 0 || value > 0xffff)
    throw new RangeError("Invalid table dimension");
}
/** Declared cell frames at 96 DPI. Row floors and optional content heights
 * are pixels. Does not infer page cuts inside a cell or scale a floating table. */
export function layoutTableGrid(
  table: Table,
  floorsPx: readonly number[] = [],
  contentHeightPx?: (index: number, widthPx: number) => number,
) {
  const { rowCount, colCount, cells } = table;
  checkDimension(rowCount);
  checkDimension(colCount);
  if (!Number.isFinite(table.cellSpacing) || table.cellSpacing < 0)
    throw new RangeError("Invalid cell spacing");
  const gap = hwpUnitToPx(table.cellSpacing);
  if (floorsPx.length && floorsPx.length !== rowCount)
    throw new RangeError("Invalid row floors");
  const heights = floorsPx.length
    ? Array.from(floorsPx)
    : Array<number>(rowCount).fill(0);
  if (heights.some((h) => !Number.isFinite(h) || h < 0))
    throw new RangeError("Invalid row height");
  const columns: Span[] = [],
    rows: Span[] = [];
  const reach = Array.from({ length: rowCount }, (_, i) => i + 1);
  for (const c of cells) {
    checkDimension(c.rowSpan);
    checkDimension(c.colSpan);
    if (
      !Number.isInteger(c.row) ||
      !Number.isInteger(c.col) ||
      c.row < 0 ||
      c.col < 0 ||
      c.row + c.rowSpan > rowCount ||
      c.col + c.colSpan > colCount
    )
      throw new RangeError("Cell outside table grid");
    if (
      !Number.isFinite(c.height) ||
      !Number.isFinite(c.width) ||
      c.height < 0 ||
      c.width < 0
    )
      throw new RangeError("Invalid cell extent");
    columns.push({
      start: c.col,
      count: c.colSpan,
      size: hwpUnitToPx(c.width) - gap * (c.colSpan - 1),
    });
    reach[c.row] = Math.max(reach[c.row] ?? 0, c.row + c.rowSpan);
  }
  const widths = columnWidths(colCount, columns),
    x = offsets(widths, gap);
  const padded = cells.map((c, i) => {
    const pad = effectivePadding(c, table.padding);
    const left = x[c.col] ?? 0;
    const width = (x[c.col + c.colSpan] ?? 0) - left - gap;
    const inner = Math.max(0, width - hwpUnitToPx(pad.left + pad.right));
    const min = contentHeightPx?.(i, inner) ?? 0;
    if (!Number.isFinite(min) || min < 0)
      throw new RangeError("Invalid content height");
    rows.push({
      start: c.row,
      count: c.rowSpan,
      size:
        Math.max(
          hwpUnitToPx(c.height),
          min + hwpUnitToPx(pad.top + pad.bottom),
        ) -
        gap * (c.rowSpan - 1),
    });
    return { left, width, inner, pad };
  });
  // Solve in end-boundary order, assigning deficits only to the final row.
  rows.sort(
    (a, b) => a.start + a.count - (b.start + b.count) || a.count - b.count,
  );
  for (const span of rows) {
    const known = sum(heights, span),
      last = span.start + span.count - 1;
    if (span.size > known + 1e-6)
      heights[last] = (heights[last] ?? 0) + (span.size - known);
  }
  const y = offsets(heights, gap);
  const blocks: { start: number; end: number; height: number }[] = [];
  for (let start = 0; start < rowCount; ) {
    let end = start + 1;
    for (let i = start; i < end; i++) end = Math.max(end, reach[i] ?? 0);
    blocks.push({ start, end, height: (y[end] ?? 0) - (y[start] ?? 0) - gap });
    start = end;
  }
  const headerReach = new Uint16Array(rowCount);
  for (const cell of cells)
    if (cell.isHeader)
      headerReach[cell.row] = Math.max(
        headerReach[cell.row] ?? 0,
        cell.row + cell.rowSpan,
      );
  let headerRows = 0;
  for (let r = 0; r < rowCount && r <= headerRows; r++)
    headerRows = Math.max(headerRows, headerReach[r] ?? 0);
  for (const block of blocks) {
    if (block.start >= headerRows) break;
    headerRows = Math.max(headerRows, block.end);
  }
  const frames = padded.map(({ left, width, inner, pad }, index) => {
    const c = cells[index];
    if (!c) throw new RangeError("Missing table cell");
    const top = y[c.row] ?? 0,
      height = (y[c.row + c.rowSpan] ?? 0) - top - gap;
    return {
      x: left,
      y: top,
      width,
      height,
      body: {
        x: left + hwpUnitToPx(pad.left),
        y: top + hwpUnitToPx(pad.top),
        width: inner,
        height: Math.max(0, height - hwpUnitToPx(pad.top + pad.bottom)),
      },
    };
  });
  return {
    widths,
    heights,
    blocks,
    frames,
    headerRows,
    width: (x[colCount] ?? 0) - gap,
    height: (y[rowCount] ?? 0) - gap,
  };
}

/** Whole-row fragmentation in a fixed-width page body. Keep cells connected
 * by row spans together. A cell requiring internal cuts needs a text cursor. */
export function paginateTableRows(
  table: Table,
  grid: ReturnType<typeof layoutTableGrid>,
  pageHeight: number,
  firstTop = 0,
  contentMinimums?: ReadonlyMap<number, number>,
) {
  if (
    !Number.isFinite(pageHeight) ||
    pageHeight <= 0 ||
    !Number.isFinite(firstTop) ||
    firstTop < 0 ||
    firstTop > pageHeight
  )
    throw new RangeError("Invalid table page dimensions");
  if (
    table.rowCount !== grid.heights.length ||
    grid.frames.length !== table.cells.length
  )
    throw new RangeError("Mismatched table grid");
  const gap = hwpUnitToPx(table.cellSpacing);
  const y = offsets(grid.heights, gap);
  const header =
    table.repeatHeader && grid.headerRows < table.rowCount
      ? grid.headerRows
      : 0;
  const fragments: {
    page: number;
    top: number;
    start: number;
    end: number;
    repeatedRows: number;
    height: number;
  }[] = [];
  const groups =
    table.pageBreak === "None"
      ? [{ start: 0, end: table.rowCount }]
      : grid.blocks;
  const body = header ? groups.find((b) => b.start === header) : undefined;
  let page = 0,
    top = firstTop,
    i = 0;
  while (i < groups.length) {
    const group = groups[i];
    if (!group) throw new RangeError("Missing row group");
    const start = group.start;
    const repeatedRows = start > 0 ? header : 0;
    const headerExtent = y[repeatedRows] ?? 0;
    let end = start,
      height = 0;
    while (i < groups.length) {
      const next = groups[i];
      if (!next) break;
      if (
        start === 0 &&
        header > 0 &&
        next.end <= header &&
        header < table.rowCount
      ) {
        // Measure the whole leading header with the first body group.

        if (body && (y[body.end] ?? 0) - gap + top > pageHeight + 1e-6) break;
      }
      const candidate =
        headerExtent + (y[next.end] ?? 0) - (y[start] ?? 0) - gap;
      if (top + candidate > pageHeight + 1e-6) {
        // RowBreak can use the remaining physical frame when only the
        // declared blank tail of an ordinary row would cross the boundary.
        const minimum = contentMinimums?.get(next.start);
        const available = pageHeight - top - hwpUnitToPx(100);
        const prior = candidate - (grid.heights[next.start] ?? 0);
        if (
          table.pageBreak === "RowBreak" &&
          next.start > start &&
          next.end === next.start + 1 &&
          minimum !== undefined &&
          minimum > 0 &&
          prior + minimum <= available + 1e-6
        ) {
          end = next.end;
          height = available;
          i++;
        }
        break;
      }
      end = next.end;
      height = candidate;
      i++;
    }
    if (end === start) {
      if (top === 0)
        throw new RangeError("Table block requires internal fragmentation");
    } else fragments.push({ page, top, start, end, repeatedRows, height });
    page++;
    top = 0;
  }
  return fragments;
}

/** Position whole-cell frames relative to each fragment's body origin.
 * The caller supplies the resolved anchor for each page, including mirroring. */
export function placeTableCells(
  table: Table,
  grid: ReturnType<typeof layoutTableGrid>,
  fragments: ReturnType<typeof paginateTableRows>,
  origin: (page: number) => { x: number; y: number },
) {
  const byRow = new Map<number, number[]>();
  for (const [index, c] of table.cells.entries()) {
    const list = byRow.get(c.row);
    if (list) list.push(index);
    else byRow.set(c.row, [index]);
  }
  const y = offsets(grid.heights, hwpUnitToPx(table.cellSpacing));
  return fragments.map((fragment) => {
    const anchor = origin(fragment.page);
    if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y))
      throw new RangeError("Invalid table anchor");
    const cells = [];
    for (const repeated of [true, false]) {
      const first = repeated ? 0 : fragment.start;
      const end = repeated ? fragment.repeatedRows : fragment.end;
      const dy =
        anchor.y +
        fragment.top +
        (repeated ? 0 : (y[fragment.repeatedRows] ?? 0) - (y[first] ?? 0));
      for (let row = first; row < end; row++) {
        for (const index of byRow.get(row) ?? []) {
          const frame = grid.frames[index],
            cell = table.cells[index];
          if (!frame || !cell || cell.row + cell.rowSpan > end)
            throw new RangeError("Incomplete cell frame");
          const trim =
            !repeated && cell.row + cell.rowSpan === end
              ? Math.max(
                  0,
                  dy +
                    frame.y +
                    frame.height -
                    anchor.y -
                    fragment.top -
                    fragment.height,
                )
              : 0;
          cells.push({
            index,
            repeated,
            ...frame,
            height: frame.height - trim,
            x: anchor.x + frame.x,
            y: dy + frame.y,
            body: {
              ...frame.body,
              height: Math.max(0, frame.body.height - trim),
              x: anchor.x + frame.body.x,
              y: dy + frame.body.y,
            },
          });
        }
      }
    }
    return { ...fragment, cells };
  });
}

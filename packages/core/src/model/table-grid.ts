import type { Table } from "./section.js";

const u16 = (n: number) => Number.isInteger(n) && n >= 0 && n <= 65535;
const end = (start: number, span: number) => Math.min(65535, start + span);

/** Rebuild after changing the cell positions, order, spans or table dimensions. */
export class TableGrid {
  readonly #table: Table;
  readonly #indices: Uint32Array | undefined;
  constructor(table: Table) {
    this.#table = table;
    const { rowCount, colCount, cells } = table;
    if (!u16(rowCount) || !u16(colCount))
      throw new RangeError("Invalid table dimensions");
    const size = rowCount * colCount;
    let work = size;
    for (const c of cells) {
      if (!u16(c.row) || !u16(c.col) || !u16(c.rowSpan) || !u16(c.colSpan))
        throw new RangeError("Invalid cell bounds");
      work += c.rowSpan * c.colSpan;
    }
    // Bound eager setup by the input size, including overlapping spans.
    if (!size || work > 4 * cells.length + 1024) return;
    const indices = new Uint32Array(size);
    this.#indices = indices;
    for (const [i, c] of cells.entries()) {
      const stop = end(c.col, c.colSpan);
      for (let row = c.row; row < end(c.row, c.rowSpan); row++) {
        const base = row * colCount;
        if (base + c.col >= size) break;
        indices.fill(i + 1, base + c.col, base + stop);
      }
    }
  }
  cellIndexAt(row: number, col: number): number | undefined {
    if (!u16(row) || !u16(col)) return;
    const { rowCount, colCount, cells } = this.#table;
    // rhwp uses a flat index even for irregular rows (#2722, #4264).
    const index = row * colCount + col;
    if (index >= rowCount * colCount) return;
    if (this.#indices) {
      const entry = this.#indices[index];
      return entry ? entry - 1 : undefined;
    }
    // Last writer wins. Test the last possible row without expanding the span.
    for (let i = cells.length - 1; i >= 0; i--) {
      const c = cells[i];
      if (!c) continue;
      const r = Math.min(
        end(c.row, c.rowSpan) - 1,
        Math.floor((index - c.col) / colCount),
      );
      if (r >= c.row && index - r * colCount < end(c.col, c.colSpan)) return i;
    }
    return;
  }
  cellAt(row: number, col: number) {
    const index = this.cellIndexAt(row, col);
    return index === undefined ? undefined : this.#table.cells[index];
  }
}

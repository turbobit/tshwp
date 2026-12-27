import type { CellLocation } from "./messages";

function newTable(
  location: CellLocation,
  parent: DocumentFragment | HTMLElement,
) {
  const frame = document.createElement("div");
  frame.className = "table-scroll";
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute(
    "aria-label",
    `표 ${location.table} · ${location.rows}행 ${location.cols}열`,
  );
  const table = document.createElement("table");
  table.setAttribute("aria-rowcount", String(location.rows));
  table.setAttribute("aria-colcount", String(location.cols));
  const body = table.createTBody();
  frame.append(table);
  parent.append(frame);
  return {
    body,
    rows: new Map<number, HTMLTableRowElement>(),
    cells: new Map<number, HTMLTableCellElement>(),
  };
}

/** A fragment contains just the cells contributing text to this reading window. */
export function tableView(root: DocumentFragment) {
  const tables = new Map<number, ReturnType<typeof newTable>>();
  const owners = new Map<number, HTMLElement>();
  return (
    index: number,
    location: CellLocation | undefined,
    p: HTMLParagraphElement,
  ) => {
    if (!location) {
      root.append(p);
      return;
    }
    let view = tables.get(location.table);
    if (!view) {
      view = newTable(location, owners.get(location.parent) ?? root);
      tables.set(location.table, view);
    }
    let cell = view.cells.get(location.cell);
    if (!cell) {
      let tr = view.rows.get(location.row);
      if (!tr) {
        tr = view.body.insertRow();
        tr.setAttribute("aria-rowindex", String(location.row + 1));
        view.rows.set(location.row, tr);
      }
      cell = document.createElement(location.header ? "th" : "td");
      cell.setAttribute("aria-colindex", String(location.col + 1));
      cell.rowSpan = location.rowSpan;
      cell.colSpan = location.colSpan;
      tr.append(cell);
      view.cells.set(location.cell, cell);
    }
    owners.set(index, cell);
    cell.append(p);
  };
}

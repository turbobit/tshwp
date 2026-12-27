import type { SaxesTagNS } from "saxes";
import { ColumnDef } from "../../model/page.js";
import { attr, integer, parseColor } from "./header.js";
const lines = [
  "NONE",
  "SOLID",
  "DASH",
  "DOT",
  "DASH_DOT",
  "DASH_DOT_DOT",
  "LONG_DASH",
  "CIRCLE",
];
const thickness = [
  0.1, 0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 1, 1.5, 2, 3, 4,
];
export function readColumns(t: SaxesTagNS) {
  const c = new ColumnDef();
  const type = attr(t, "type"),
    direction = attr(t, "layout");
  c.columnType =
    type === "BalancedNewspaper"
      ? "Distribute"
      : type === "Parallel"
        ? "Parallel"
        : "Normal";
  c.direction =
    direction === "RIGHT"
      ? "RightToLeft"
      : direction === "MIRROR"
        ? "Mirror"
        : "LeftToRight";
  c.columnCount = integer(attr(t, "colCount"), 0, 65535);
  c.sameWidth = integer(attr(t, "sameSz"), 0, 255) !== 0;
  c.spacing = integer(attr(t, "sameGap"), -32768, 32767);
  return c;
}
function saturated(text: string) {
  if (!/^[+-]?\d+$/.test(text)) return 0;
  const trimmed = text.replace(/^([+-]?)0+/, "$1");
  if (trimmed.length > 20) return 0;
  if (!trimmed || trimmed === "+" || trimmed === "-") return 0;
  const n = BigInt(trimmed);
  if (BigInt.asIntN(64, n) !== n) return 0;
  return Math.min(32767, Math.max(-32768, Number(n)));
}
export function columnProperty(c: ColumnDef, t: SaxesTagNS) {
  if (t.local === "colSz") {
    c.widths.push(saturated(attr(t, "width")));
    c.gaps.push(Math.max(0, saturated(attr(t, "gap"))));
    c.proportionalWidths = true;
  } else if (t.local === "colLine") {
    if (t.attributes.type) {
      const id = lines.indexOf(attr(t, "type"));
      c.separatorType = id < 0 ? 1 : id;
    }
    if (t.attributes.width) {
      const mm = Number(attr(t, "width").trim().split(/\s+/)[0] || "0.12");
      const id = thickness.findIndex(
        (limit) => (Number.isNaN(mm) ? 0.12 : mm) <= limit,
      );
      c.separatorWidth = id < 0 ? 15 : id;
    }
    if (t.attributes.color) c.separatorColor = parseColor(attr(t, "color"));
  }
}

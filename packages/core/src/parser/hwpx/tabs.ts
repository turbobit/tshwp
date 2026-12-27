import type { TabExtension } from "../../model/section.js";
import type { SaxesTagNS } from "saxes";
import { TabDef, type TabItem } from "../../model/style.js";
import { attr, integer } from "./header.js";
const types = ["LEFT", "RIGHT", "CENTER", "DECIMAL"];
const leaders = [
  "NONE",
  "SOLID",
  "DOT",
  "DASH",
  "DASH_DOT",
  "DASH_DOT_DOT",
  "LONG_DASH",
  "CIRCLE",
  "DOUBLE_LINE",
  "THIN_THICK",
  "THICK_THIN",
  "TRIM",
];
const alternate = [
  "DOUBLE_SLIM",
  "SLIM_THICK",
  "THICK_SLIM",
  "SLIM_THICK_SLIM",
];
export class TabReader {
  readonly def = new TabDef();
  private units = false;
  private fallback = false;
  private found = false;
  private defaults: TabItem[] = [];
  constructor(t: SaxesTagNS) {
    this.def.autoTabLeft = attr(t, "autoTabLeft") === "1";
    this.def.autoTabRight = attr(t, "autoTabRight") === "1";
  }
  open(t: SaxesTagNS) {
    if (t.local === "case")
      this.units = Object.values(t.attributes).some((a) =>
        a.value.includes("HwpUnitChar"),
      );
    if (t.local === "default") this.fallback = true;
    if (t.local !== "tabItem" || !t.isSelfClosing) return;
    const leader = attr(t, "leader"),
      alias = alternate.indexOf(leader);
    const raw = integer(attr(t, "pos"), 0, 0xffffffff);
    const item = {
      position: this.units ? Math.min(0xffffffff, raw * 2) : raw,
      hwpxCasePositionChar: this.units && attr(t, "unit") === "CHAR",
      tabType: Math.max(0, types.indexOf(attr(t, "type"))),
      fillType: alias >= 0 ? alias + 8 : Math.max(0, leaders.indexOf(leader)),
    };
    if (this.units) this.found = true;
    if (!this.units && this.fallback) this.defaults.push(item);
    else this.def.tabs.push(item);
  }
  close(name: string) {
    if (name === "case") this.units = false;
    if (name === "default") this.fallback = false;
    if (name !== "tabPr") return;
    const tabs = this.def.tabs;
    if (!this.found && this.defaults.length) this.def.tabs = this.defaults;
    else if (this.found && tabs.length === this.defaults.length) {
      // The half-scale representation loses the low bit on odd positions.
      for (const [i, item] of tabs.entries()) {
        const fallback = this.defaults[i];
        if (fallback && Math.abs(item.position - fallback.position) <= 1)
          item.position = fallback.position;
      }
    }
  }
}
export function tabExtension(t: SaxesTagNS): TabExtension {
  const word = (key: string) => integer(attr(t, key), 0, 65535, -1);
  const width = word("width"),
    type = word("type"),
    leader = word("leader");
  const reserved = width === 0 && type === 0 && leader === 0 ? 32 : 0;
  return [
    Math.max(width, 0),
    0,
    ((Math.max(0, type) & 255) << 8) | (Math.max(0, leader) & 255),
    reserved,
    reserved,
    reserved,
    9,
  ];
}

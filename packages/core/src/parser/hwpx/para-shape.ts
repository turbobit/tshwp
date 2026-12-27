import type { SaxesTagNS } from "saxes";
import { ParaShape } from "../../model/style.js";
import { attr, integer } from "./header.js";

const clamp = (n: number) => Math.max(-2147483648, Math.min(2147483647, n));
const double = (n: number, char = false) => clamp(clamp(n * 2) + Number(char));
const value = (t: SaxesTagNS, key = "value") =>
  integer(attr(t, key), -2147483648, 2147483647);
const ref = (t: SaxesTagNS, key: string) => integer(attr(t, key), 0, 65535);
const keys = [
  "marginLeft",
  "marginRight",
  "indent",
  "spacingBefore",
  "spacingAfter",
] as const;
function spacing(t: SaxesTagNS): ParaShape["lineSpacingType"] {
  switch (attr(t, "type")) {
    case "FIXED":
      return "Fixed";
    case "SPACEONLY":
    case "SPACE_ONLY":
    case "BETWEEN_LINES":
      return "SpaceOnly";
    case "AT_LEAST":
    case "MINIMUM":
      return "Minimum";
    default:
      return "Percent";
  }
}

class Branch {
  unit = false;
  paragraph = false;
  fallback = false;
  found = false;
  foundHeading = false;
  caseSpacing?: number;
  defaults: Partial<ParaShape> = {};
}
export class ParaReader {
  readonly shape = new ParaShape();
  private branch: Branch | undefined;
  private plainSpacing = false;
  private inMargin = false;
  constructor(
    t: SaxesTagNS,
    shapes: ParaShape[],
    private readonly physical: boolean,
  ) {
    const id = t.attributes.id
      ? integer(attr(t, "id"), 0, 0xffffffff)
      : shapes.length;
    this.shape.condenseMinSpace = Math.min(
      75,
      integer(attr(t, "condense"), 0, 0xffffffff),
    );
    this.shape.lineSpacing = 160;
    this.shape.tabDefId = ref(t, "tabPrIDRef");
    if (id <= 65535) {
      while (shapes.length < id) shapes.push(new ParaShape());
      shapes[id] = this.shape;
    }
  }
  open(t: SaxesTagNS) {
    const p = this.shape,
      b = this.branch;
    const name = t.local;
    if (name === "switch") {
      this.branch = new Branch();
      return;
    }
    if (b) {
      if (name === "case") {
        const values = Object.values(t.attributes);
        b.unit = values.some((a) => a.value.includes("HwpUnitChar"));
        b.paragraph = values.some(
          (a) => a.value === "http://www.hancom.co.kr/hwpml/2016/paragraph",
        );
        return;
      }
      if (name === "default") {
        b.fallback = true;
        return;
      }
      if (name === "heading") {
        if (!b.paragraph && !(b.fallback && !b.foundHeading)) return;
        if (b.paragraph) b.foundHeading = true;
      } else if (!b.unit && !b.fallback) return;
    }
    const target = b?.fallback ? b.defaults : p;
    const key = keys[["left", "right", "intent", "prev", "next"].indexOf(name)];
    if (key && t.attributes.value && (b || this.inMargin)) {
      const unit = attr(t, "unit");
      const scaled = b
        ? b.unit
        : this.physical && (unit === "CHAR" || unit === "HWPUNIT");
      target[key] = scaled ? double(value(t), unit === "CHAR") : value(t);
      if (b?.unit) b.found = true;
      return;
    }
    switch (name) {
      case "margin": {
        if (b) return;
        this.inMargin = true;
        for (const [i, k] of [
          "left",
          "right",
          "indent",
          "prev",
          "next",
        ].entries()) {
          const field = keys[i];
          if (field && t.attributes[k]) p[field] = value(t, k);
        }
        break;
      }
      case "autoSpacing":
        if (t.attributes.eAsianEng)
          p.autoSpaceKrEn = ["1", "true"].includes(attr(t, "eAsianEng"));
        if (t.attributes.eAsianNum)
          p.autoSpaceKrNum = ["1", "true"].includes(attr(t, "eAsianNum"));
        break;
      case "breakSetting": {
        const latin = attr(t, "breakLatinWord");
        if (t.attributes.breakLatinWord)
          p.englishBreakUnit =
            latin === "HYPHENATION" ? 1 : latin === "BREAK_WORD" ? 2 : 0;
        if (t.attributes.breakNonLatinWord)
          p.koreanBreakUnit = Number(
            attr(t, "breakNonLatinWord") === "KEEP_WORD",
          );
        break;
      }
      case "align": {
        const align = attr(t, "horizontal");
        p.alignment =
          align === "LEFT"
            ? "Left"
            : align === "RIGHT"
              ? "Right"
              : align === "CENTER"
                ? "Center"
                : align === "DISTRIBUTE"
                  ? "Distribute"
                  : align === "DISTRIBUTE_SPACE"
                    ? "Split"
                    : "Justify";
        break;
      }
      case "heading": {
        const type = attr(t, "type");
        p.headType =
          type === "OUTLINE"
            ? "Outline"
            : type === "NUMBER" || type === "NUMBERING"
              ? "Number"
              : type === "BULLET"
                ? "Bullet"
                : "None";
        p.numberingId = ref(t, "idRef");
        p.paraLevel = integer(attr(t, "level"), 0, 255);
        break;
      }
      case "border":
        p.borderFillId = ref(t, "borderFillIDRef");
        p.borderSpacing = ["Left", "Right", "Top", "Bottom"].map((side) =>
          integer(attr(t, "offset" + side), -32768, 32767),
        );
        break;
      case "lineSpacing":
        if (!b) this.plainSpacing = true;
        if (b?.unit) b.found = true;
        if (t.attributes.type) target.lineSpacingType = spacing(t);
        if (t.attributes.value) {
          const n = value(t);
          if (b?.unit) b.caseSpacing = n;
          target.lineSpacing =
            b?.unit && p.lineSpacingType !== "Percent" ? double(n) : n;
        }
        break;
    }
  }
  close(name: string) {
    const b = this.branch,
      p = this.shape;
    if (name === "margin") this.inMargin = false;
    if (
      name === "paraPr" &&
      this.plainSpacing &&
      this.physical &&
      p.lineSpacingType !== "Percent"
    )
      p.lineSpacing = double(p.lineSpacing);
    if (!b) return;
    if (name === "case") {
      b.unit = false;
      b.paragraph = false;
    }
    if (name === "default") b.fallback = false;
    if (name !== "switch") return;
    if (!b.found) Object.assign(p, b.defaults);
    else {
      const exact = b.defaults.lineSpacing;
      if (
        p.lineSpacingType !== "Percent" &&
        b.caseSpacing !== undefined &&
        exact !== undefined &&
        b.caseSpacing !== exact &&
        Math.abs(exact - b.caseSpacing * 2) <= 1
      )
        p.lineSpacing = exact;
      if (!this.physical) {
        for (const key of keys) p[key] = Math.trunc(p[key] / 2) || 0;
        if (p.lineSpacingType !== "Percent")
          p.lineSpacing = Math.trunc(p.lineSpacing / 2) || 0;
      }
    }
    this.branch = undefined;
  }
}

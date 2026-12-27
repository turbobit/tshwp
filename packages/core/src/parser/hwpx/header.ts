import type { SaxesTagNS } from "saxes";
import { CharShape, type Style } from "../../model/style.js";
export const attr = (tag: SaxesTagNS, name: string) =>
  tag.attributes[name]?.value ?? "";
export function integer(text: string, min: number, max: number, fallback = 0) {
  if (!/^[+-]?\d+$/.test(text)) return fallback;
  const n = Number(text);
  return n >= min && n <= max ? n : fallback;
}
export function parseNamedStyle(tag: SaxesTagNS): Style {
  return {
    localName: attr(tag, "name"),
    englishName: attr(tag, "engName"),
    styleType: ["CHAR", "CHARACTER"].includes(attr(tag, "type")) ? 1 : 0,
    nextStyleId: integer(attr(tag, "nextStyleIDRef"), 0, 255),
    langId: integer(attr(tag, "langID"), -32768, 32767, 1042),
    paraShapeId: integer(attr(tag, "paraPrIDRef"), 0, 65535),
    charShapeId: integer(attr(tag, "charPrIDRef"), 0, 65535),
    lockForm: attr(tag, "lockForm") === "1",
  };
}
const languages = [
  "hangul",
  "latin",
  "hanja",
  "japanese",
  "other",
  "symbol",
  "user",
];
const lineShapes = [
  "SOLID",
  "DOT",
  "DASH",
  "DASH_DOT",
  "DASH_DOT_DOT",
  "LONG_DASH",
  "CIRCLE",
  "DOUBLE_SLIM",
  "SLIM_THICK",
  "THICK_SLIM",
  "SLIM_THICK_SLIM",
  "WAVE",
  "DOUBLEWAVE",
];
export function parseColor(text: string) {
  if (text === "none" || !text) return 0xffffffff;
  const hex = text.replace(/^#+/, "");
  if (!/^(?:[a-f0-9]{6}|[a-f0-9]{8})$/i.test(hex)) return 0;
  const v = Number.parseInt(hex, 16);
  return ((v & 0xff00ff00) | ((v & 255) << 16) | ((v >>> 16) & 255)) >>> 0;
}
function lineShape(value: string) {
  return lineShapes.indexOf(value === "DOUBLE_WAVE" ? "DOUBLEWAVE" : value);
}
export function openCharShape(t: SaxesTagNS, shapes: CharShape[]) {
  const c = new CharShape();
  c.baseSize = integer(attr(t, "height"), -2147483648, 2147483647);
  c.borderFillId = integer(attr(t, "borderFillIDRef"), 0, 65535);
  if (t.attributes.textColor) c.textColor = parseColor(attr(t, "textColor"));
  if (t.attributes.shadeColor) c.shadeColor = parseColor(attr(t, "shadeColor"));
  c.useFontSpace = ["1", "true"].includes(attr(t, "useFontSpace"));
  c.kerning = ["1", "true"].includes(attr(t, "useKerning"));
  c.emphasisDot =
    1 +
    ["DOT_ABOVE", "RING_ABOVE", "TILDE", "CARON", "SIDE", "COLON"].indexOf(
      attr(t, "symMark"),
    );
  const id = t.attributes.id
    ? integer(attr(t, "id"), 0, 0xffffffff)
    : shapes.length;
  if (id <= 65535) {
    while (shapes.length < id) shapes.push(new CharShape());
    shapes[id] = c;
  }
  return c;
}
export function applyCharProperty(c: CharShape, t: SaxesTagNS) {
  const type = attr(t, "type");
  switch (t.local) {
    case "fontRef":
    case "spacing":
    case "ratio":
    case "relSz":
    case "offset": {
      const values =
        t.local === "fontRef"
          ? c.fontIds
          : t.local === "spacing"
            ? c.spacings
            : t.local === "ratio"
              ? c.ratios
              : t.local === "relSz"
                ? c.relativeSizes
                : c.charOffsets;
      const signed = t.local === "spacing" || t.local === "offset";
      for (const [i, key] of languages.entries()) {
        if (t.attributes[key])
          values[i] = integer(
            attr(t, key),
            signed ? -128 : 0,
            signed ? 127 : t.local === "fontRef" ? 65535 : 255,
          );
      }
      break;
    }
    case "bold":
    case "italic":
    case "emboss":
    case "engrave":
    case "subscript":
      c[t.local] = true;
      break;
    case "supscript":
      c.superscript = true;
      break;
    case "underline": {
      const shape = t.attributes.shape ? lineShape(attr(t, "shape")) : 0;
      c.underlineType =
        shape < 0
          ? "None"
          : type === "BOTTOM"
            ? "Bottom"
            : type === "CENTER"
              ? "Center"
              : type === "TOP"
                ? "Top"
                : "None";
      if (shape >= 0) c.underlineShape = shape;
      if (t.attributes.color) c.underlineColor = parseColor(attr(t, "color"));
      break;
    }
    case "strikeout": {
      const shape = lineShape(attr(t, "shape"));
      c.strikethrough = shape >= 0;
      c.strikeShape = Math.max(0, shape);
      if (t.attributes.color) c.strikeColor = parseColor(attr(t, "color"));
      break;
    }
    case "outline":
      c.outlineType =
        1 +
        [
          "SOLID",
          "DASH",
          "DOT",
          "DASH_DOT",
          "DASH_DOT_DOT",
          "LONG_DASH",
          "CIRCLE",
        ].indexOf(type);
      break;
    case "shadow":
      c.shadowType = type === "DROP" ? 1 : type === "CONTINUOUS" ? 2 : 0;
      if (t.attributes.color) c.shadowColor = parseColor(attr(t, "color"));
      c.shadowOffsetX = integer(attr(t, "offsetX"), -128, 127);
      c.shadowOffsetY = integer(attr(t, "offsetY"), -128, 127);
      break;
  }
}

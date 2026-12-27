import type { SaxesTagNS } from "saxes";
import type { Style } from "../../model/style.js";
const attr = (tag: SaxesTagNS, name: string) =>
  tag.attributes[name]?.value ?? "";
function integer(text: string, min: number, max: number, fallback = 0) {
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

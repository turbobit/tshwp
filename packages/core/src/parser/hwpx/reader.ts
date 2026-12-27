import { SaxesParser, type SaxesTagNS } from "saxes";
import { XmlPackage } from "./zip.js";
import {
  normalizeLines,
  type Paragraph,
  type TextSection,
} from "../../model/section.js";
const attr = (t: SaxesTagNS, key: string) => t.attributes[key]?.value ?? "";
const num = (t: SaxesTagNS, key: string) => {
  const n = Number(attr(t, key));
  return Number.isSafeInteger(n) ? n : 0;
};
function xml(input: string) {
  const parser = new SaxesParser({ xmlns: true });
  parser.on("doctype", () => {
    throw new Error("DTD not supported");
  });
  return {
    parser,
    run() {
      parser.write(input).close();
    },
  };
}
const slots = new Set([
  "tbl",
  "pic",
  "line",
  "rect",
  "ellipse",
  "arc",
  "polygon",
  "curve",
  "connectLine",
  "container",
  "chart",
  "ole",
  "equation",
  "textart",
  "unknownObj",
  "btn",
  "checkBtn",
  "radioBtn",
  "comboBox",
  "edit",
  "compose",
  "dutmal",
]);
const inline = new Map([
  ["lineBreak", "\n"],
  ["columnBreak", "\n"],
  ["tab", "\t"],
  ["nbSpace", "\u00a0"],
  ["fwSpace", "\u2007"],
  ["softHyphen", "\u00ad"],
]);
function section(input: string): TextSection {
  const { parser, run } = xml(input);
  const paragraphs: Paragraph[] = [];
  const stack: {
    p: Paragraph;
    position: number;
    inText: boolean;
    secPr: boolean;
    shape: number;
    depth: number;
  }[] = [];
  const tags: string[] = [];
  function append(text: string) {
    const state = stack.at(-1);
    if (!state?.inText) return;
    state.p.text += text;
    for (const c of text) {
      state.p.charOffsets.push(state.position);
      state.position += c === "\t" ? 8 : c.length;
    }
  }
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("opentag", (tag) => {
    const name = tag.local;
    const parent = tags.at(-1);
    tags.push(name);
    if (tags.length === 1 && name !== "sec")
      throw new Error("Invalid HWPX section");
    const state = stack.at(-1);
    if (name === "p") {
      const p: Paragraph = {
        text: "",
        charOffsets: [],
        lines: [],
        charShapes: [],
        children: [],
        styleId: num(tag, "styleIDRef"),
        paraShapeId: num(tag, "paraPrIDRef"),
        breakFlags:
          (num(tag, "pageBreak") ? 4 : 0) | (num(tag, "columnBreak") ? 8 : 0),
      };
      (state?.p.children ?? paragraphs).push(p);
      stack.push({
        p,
        position: 0,
        inText: false,
        secPr: false,
        shape: 0,
        depth: tags.length,
      });
      return;
    }
    if (!state) return;
    const { p } = state;
    if (name === "run" && parent === "p") {
      const shape = attr(tag, "charPrIDRef")
        ? num(tag, "charPrIDRef")
        : state.shape;
      if (!state.secPr || state.shape !== shape)
        p.charShapes.push({ startPos: state.position, charShapeId: shape });
      state.secPr = false;
      state.shape = shape;
    } else if (name === "t" && parent === "run") state.inText = true;
    else if (state.inText) append(inline.get(name) ?? "");
    else if (name === "lineseg" && parent === "linesegarray") {
      p.lines.push({
        textStart: num(tag, "textpos"),
        verticalPos: num(tag, "vertpos"),
        lineHeight: num(tag, "vertsize"),
        textHeight: num(tag, "textheight"),
        baselineDistance: num(tag, "baseline"),
        lineSpacing: num(tag, "spacing"),
        columnStart: num(tag, "horzpos"),
        segmentWidth: num(tag, "horzsize"),
        tag: num(tag, "flags"),
      });
    } else if (name === "secPr" && parent === "run") {
      state.position += 8;
      state.secPr = true;
      p.breakFlags |= 1;
    } else if (name === "autoNum" && parent === "ctrl") {
      p.charOffsets.push(state.position);
      p.text += " ";
      state.position += 8;
    } else if (name === "colPr" && parent === "ctrl") {
      state.position += 8;
      p.breakFlags |= 2;
    } else if ((parent === "run" && slots.has(name)) || parent === "ctrl")
      state.position += 8;
  });
  parser.on("closetag", (tag) => {
    const state = stack.at(-1);
    if (state && tag.local === "p" && tags.length === state.depth) {
      state.p.lines = normalizeLines(state.p.lines);
      stack.pop();
    } else if (state && tag.local === "t") state.inText = false;
    tags.pop();
  });
  run();
  return { paragraphs };
}
export function readHwpxText(data: Uint8Array) {
  const zip = new XmlPackage(data);
  const manifest = xml(zip.read("Contents/content.hpf"));
  const ids = new Map<string, string>();
  const order: string[] = [];
  manifest.parser.on("opentag", (tag) => {
    if (tag.local === "item") {
      const href = attr(tag, "href");
      if (/^Contents\/section\d+\.xml$/.test(href))
        ids.set(attr(tag, "id"), href);
    } else if (tag.local === "itemref") order.push(attr(tag, "idref"));
  });
  manifest.run();
  const header = xml(zip.read("Contents/header.xml"));
  let count = 0;
  header.parser.on("opentag", (t) => {
    if (t.local === "head") count = num(t, "secCnt");
  });
  header.run();
  const names = [...zip.names()].filter((n) =>
    /^Contents\/section\d+\.xml$/.test(n),
  );
  const paths = order.map((id) => ids.get(id)).filter((n): n is string => !!n);
  if (!paths.length)
    paths.push(
      ...names.sort(
        (a, b) => Number(a.slice(16, -4)) - Number(b.slice(16, -4)),
      ),
    );
  if (
    !paths.length ||
    paths.length !== names.length ||
    new Set(paths).size !== paths.length ||
    (count && count !== paths.length)
  )
    throw new Error("Inconsistent HWPX section list");
  return {
    format: "hwpx" as const,
    sections: paths.map((path) => section(zip.read(path))),
  };
}

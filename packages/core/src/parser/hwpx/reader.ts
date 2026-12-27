import { SaxesParser, type SaxesTagNS } from "saxes";
import {
  integer,
  parseNamedStyle,
  openCharShape,
  applyCharProperty,
} from "./header.js";
import { TabReader, tabExtension } from "./tabs.js";
import type { TabDef, Style, CharShape } from "../../model/style.js";
import { FontReader } from "./fonts.js";
import { ParaReader } from "./para-shape.js";
import { ParaShape } from "../../model/style.js";
import { readColumns, columnProperty } from "./columns.js";
import { PageDef } from "../../model/page.js";
import { XmlPackage } from "./zip.js";
import {
  normalizeLines,
  type Paragraph,
  type Table,
  type TableCell,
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
const borders = [
  "CHAR",
  "SHAPE_CIRCLE",
  "SHAPE_REVERSAL_CIRCLE",
  "SHAPE_RECTANGLE",
  "SHAPE_REVERSAL_RECTANGLE",
  "SHAPE_TRIANGLE",
  "SHAPE_REVERSAL_TIRANGLE",
  "SHAPE_LIGHT",
  "SHAPE_RHOMBUS",
  "SHAPE_REVERSAL_RHOMBUS",
  "SHAPE_ROUNDED_RECTANGLE",
  "SHAPE_EMPTY_CIRCULATE_TRIANGLE",
  "SHAPE_THIN_CIRCULATE_TRIANGLE",
  "SHAPE_THICK_CIRCULATE_TRIANGLE",
];
// parse_ctrl and parse_run distinguish XML Start and Empty events.
const ctrlContent = new Set([
  "autoNum",
  "indexmark",
  "fieldBegin",
  "pageHiding",
  "pageNumCtrl",
  "pageNum",
  "bookmark",
  "newNum",
]);
const ctrlWithBody = new Set([
  "header",
  "footer",
  "footNote",
  "endNote",
  "hiddenComment",
]);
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

  ["nbSpace", "\u00a0"],
  ["fwSpace", "\u2007"],
  ["softHyphen", "\u00ad"],
]);
function margins(t?: SaxesTagNS) {
  const read = (key: string) => {
    const n = t ? num(t, key) : 0;
    return n >= -32768 && n <= 32767 ? n : 0;
  };
  return {
    left: read("left"),
    right: read("right"),
    top: read("top"),
    bottom: read("bottom"),
  };
}
function section(
  input: string,
  defaultShape: () => number,
  liftTemplate: boolean,
): TextSection {
  const { parser, run } = xml(input);
  const pageDef = PageDef.a4Default();
  const paragraphs: Paragraph[] = [];
  const stack: {
    p: Paragraph;
    position: number;
    inText: boolean;
    secPr: boolean;
    horizontalSetup: boolean;
    contentControl: boolean;
    runColumn: boolean;
    templateColumn: boolean;
    shape: number;
    depth: number;
  }[] = [];
  const tables: {
    table: Table;
    owner: Paragraph;
    block: boolean;
    rows: number;
    cell?: TableCell;
    depth: number;
  }[] = [];
  const tags: string[] = [];
  function append(text: string) {
    const state = stack.at(-1);
    if (tags.at(-1) === "composeText" && tags.at(-2) === "compose") {
      const overlap = state?.p.overlaps?.at(-1);
      if (overlap) overlap.text += text;
      return;
    }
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
    if (stack.length === 1) {
      const read = (key: string) => {
        const v = num(tag, key);
        return v >= 0 && v <= 0xffffffff ? v : 0;
      };
      if (name === "pagePr" && parent === "secPr") {
        if (tag.attributes.width) pageDef.width = read("width");
        if (tag.attributes.height) pageDef.height = read("height");
        if (tag.attributes.landscape)
          pageDef.landscape =
            attr(tag, "landscape").toUpperCase() === "NARROWLY";
        if (tag.attributes.gutterType) {
          const gutter = attr(tag, "gutterType");
          pageDef.binding =
            gutter === "LEFT_RIGHT"
              ? "DuplexSided"
              : gutter === "TOP_BOTTOM"
                ? "TopFlip"
                : "SingleSided";
          pageDef.attr =
            gutter === "LEFT_RIGHT" ? 2 : gutter === "TOP_BOTTOM" ? 4 : 0;
        }
      } else if (
        name === "margin" &&
        parent === "pagePr" &&
        tags.at(-2) === "secPr"
      ) {
        for (const [key, field] of [
          ["left", "marginLeft"],
          ["right", "marginRight"],
          ["top", "marginTop"],
          ["bottom", "marginBottom"],
          ["header", "marginHeader"],
          ["footer", "marginFooter"],
          ["gutter", "marginGutter"],
        ] as const)
          if (tag.attributes[key]) pageDef[field] = read(key);
      }
    }
    tags.push(name);
    if (tags.length === 1 && name !== "sec")
      throw new Error("Invalid HWPX section");
    const state = stack.at(-1);
    const active = tables.at(-1);
    if (name === "p") {
      if (active?.cell && active.owner === state?.p && tag.isSelfClosing)
        return;
      const p: Paragraph = {
        text: "",
        charOffsets: [],
        lines: [],
        charShapes: [],
        children: [],
        styleId: num(tag, "styleIDRef"),
        paraShapeId: tag.attributes.paraPrIDRef
          ? num(tag, "paraPrIDRef")
          : defaultShape(),
        breakFlags:
          (num(tag, "pageBreak") ? 4 : 0) | (num(tag, "columnBreak") ? 8 : 0),
      };
      if (active && active.owner === state?.p) active.cell?.paragraphs.push(p);
      (state?.p.children ?? paragraphs).push(p);
      stack.push({
        p,
        position: 0,
        inText: false,
        secPr: false,
        horizontalSetup: false,
        contentControl: false,
        runColumn: false,
        templateColumn: false,
        shape: 0,
        depth: tags.length,
      });
      return;
    }
    if (!state) return;
    const { p } = state;
    if (
      (parent === "run" && (name === "secPr" || slots.has(name))) ||
      parent === "ctrl"
    ) {
      p.hasControls = true;
      if (
        parent === "ctrl"
          ? ctrlContent.has(name) ||
            (!tag.isSelfClosing && ctrlWithBody.has(name))
          : name !== "secPr" &&
            (!tag.isSelfClosing || name === "unknownObj" || name === "textart")
      )
        state.contentControl = true;
      if (parent !== "ctrl" || name !== "colPr" || state.position !== 8)
        state.horizontalSetup = false;
    }
    if (name === "compose" && parent === "run") {
      p.overlaps ??= [];
      p.overlaps.push({
        hwpWireChars: false,
        anchorOffset: state.position,
        textPosition: p.charOffsets.length,
        text: attr(tag, "composeText"),
        borderType: Math.max(0, borders.indexOf(attr(tag, "circleType"))),
        expansion: Number(attr(tag, "composeType") === "OVERLAP"),
        innerCharSize: integer(attr(tag, "charSz"), -128, 127),
        charShapeIds: [],
      });
    } else if (parent === "compose") {
      const overlap = p.overlaps?.at(-1);
      if (overlap && name === "composeText" && !tag.isSelfClosing)
        overlap.text = "";
      if (
        overlap &&
        name === "charPr" &&
        tag.isSelfClosing &&
        tag.attributes.prIDRef
      )
        overlap.charShapeIds.push(integer(attr(tag, "prIDRef"), 0, 0xffffffff));
    }
    if (name === "pic" && parent === "run") {
      p.pictures ??= [];
      p.pictures.push({
        anchorOffset: state.position,
        textPosition: p.charOffsets.length,
        treatAsChar: false,
      });
    } else if (name === "pos" && parent === "pic" && tags.at(-3) === "run") {
      const picture = p.pictures?.at(-1);
      if (picture)
        picture.treatAsChar = ["1", "true"].includes(attr(tag, "treatAsChar"));
    }
    if (name === "tbl" && parent === "run") {
      const split = attr(tag, "pageBreak");
      const table: Table = {
        treatAsChar: false,
        textPosition: p.charOffsets.length,
        anchorOffset: state.position,
        height: 0,
        padding: margins(),
        outerMargin: margins(),
        borderFillId: num(tag, "borderFillIDRef"),
        zones: [],
        pageBreak: ["TABLE", "TABLE_BREAK"].includes(split)
          ? "CellBreak"
          : ["CELL", "CELL_BREAK", "ROW", "ROW_BREAK"].includes(split)
            ? "RowBreak"
            : "None",
        rowCount: num(tag, "rowCnt"),
        colCount: num(tag, "colCnt"),
        repeatHeader: attr(tag, "repeatHeader") === "1",
        cellSpacing: num(tag, "cellSpacing"),
        cells: [],
      };

      p.tables ??= [];
      p.tables.push(table);
      tables.push({
        table,
        owner: p,
        block: attr(tag, "textWrap") === "TOP_AND_BOTTOM",
        rows: 0,
        depth: tags.length,
      });
    } else if (active && active.owner === p) {
      if (parent === "tbl" && name === "pos") {
        active.table.treatAsChar = ["1", "true"].includes(
          attr(tag, "treatAsChar"),
        );
        const align = attr(tag, "horzAlign") || "LEFT";
        const x = Number(attr(tag, "horzOffset")),
          y = Number(attr(tag, "vertOffset"));
        if (
          active.block &&
          !active.table.treatAsChar &&
          attr(tag, "flowWithText") === "1" &&
          attr(tag, "vertRelTo") === "PARA" &&
          attr(tag, "horzRelTo") === "PARA" &&
          ["", "TOP"].includes(attr(tag, "vertAlign")) &&
          (align === "LEFT" || align === "CENTER" || align === "RIGHT") &&
          Number.isInteger(x) &&
          Number.isInteger(y) &&
          x >= 0 &&
          x <= 0x7fffffff &&
          y >= 0 &&
          y <= 0x7fffffff
        )
          active.table.paragraphBlock = { align, x, y };
      }
      if (parent === "tbl" && name === "sz")
        active.table.height = num(tag, "height");
      if (name === "tr" && parent === "tbl") active.rows++;
      if (parent === "tbl" && name === "outMargin")
        active.table.outerMargin = margins(tag);
      if (parent === "tbl" && name === "inMargin")
        active.table.padding = margins(tag);
      if (name === "cellzone")
        active.table.zones.push({
          startRow: num(tag, "startRowAddr"),
          startCol: num(tag, "startColAddr"),
          endRow: num(tag, "endRowAddr"),
          endCol: num(tag, "endColAddr"),
          borderFillId: num(tag, "borderFillIDRef"),
        });
      if (name === "tc" && parent === "tr") {
        active.cell = {
          padding: margins(),
          applyInnerMargin: ["1", "true"].includes(attr(tag, "hasMargin")),
          row: Math.max(0, active.rows - 1),
          col: 0,
          rowSpan: 1,
          colSpan: 1,
          width: 0,
          height: 0,
          borderFillId: num(tag, "borderFillIDRef"),
          isHeader: ["true", "1"].includes(attr(tag, "header")),
          paragraphs: [],
        };
        active.table.cells.push(active.cell);
      }
      const c = active.cell;
      if (
        c &&
        ((name === "tc" && parent === "tr") ||
          (name === "subList" && parent === "tc"))
      ) {
        const align = attr(tag, name === "tc" ? "vAlign" : "vertAlign");
        if (align)
          c.verticalAlign =
            align === "CENTER"
              ? "Center"
              : align === "BOTTOM"
                ? "Bottom"
                : "Top";
      }
      if (c && parent === "tc") {
        if (name === "cellMargin") c.padding = margins(tag);
        if (name === "cellAddr") {
          c.row = num(tag, "rowAddr");
          c.col = num(tag, "colAddr");
        }
        if (name === "cellSpan") {
          c.rowSpan = Math.max(1, num(tag, "rowSpan"));
          c.colSpan = Math.max(1, num(tag, "colSpan"));
        }
        if (name === "cellSz") {
          c.width = num(tag, "width");
          c.height = num(tag, "height");
        }
      }
    }
    if (name === "run" && parent === "p") {
      const shape = attr(tag, "charPrIDRef")
        ? num(tag, "charPrIDRef")
        : state.shape;
      if (tag.isSelfClosing || !state.secPr || state.shape !== shape)
        p.charShapes.push({ startPos: state.position, charShapeId: shape });
      state.secPr = false;
      state.runColumn = false;
      state.shape = shape;
    } else if (name === "t" && parent === "run") state.inText = true;
    else if (name === "tab" && (state.inText || parent === "run")) {
      p.tabExtended ??= [];
      p.tabExtended.push(tabExtension(tag));
      p.charOffsets.push(state.position);
      p.text += "\t";
      state.position += 8;
    } else if (state.inText) append(inline.get(name) ?? "");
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
      state.horizontalSetup =
        state.position === 0 && attr(tag, "textDirection") === "HORIZONTAL";
      state.position += 8;
      state.secPr = true;
      state.templateColumn ||= state.runColumn;
      if (liftTemplate) p.hwpxAxisShift = (p.hwpxAxisShift ?? 0) + 8;
      p.breakFlags |= 1;
    } else if (name === "autoNum" && parent === "ctrl") {
      p.charOffsets.push(state.position);
      p.text += " ";
      state.position += 8;
    } else if (parent === "colPr") {
      const column = p.columns?.at(-1);
      if (column) columnProperty(column, tag);
    } else if (name === "colPr" && (parent === "ctrl" || parent === "secPr")) {
      p.columns ??= [];
      p.columns.push(readColumns(tag));
      state.position += 8;
      if (parent === "secPr") p.hwpxAxisShift = (p.hwpxAxisShift ?? 0) + 8;
      else {
        state.runColumn = true;
        state.templateColumn ||= state.secPr;
      }
      p.breakFlags |= 2;
    } else if ((parent === "run" && slots.has(name)) || parent === "ctrl")
      state.position += 8;
  });
  parser.on("closetag", (tag) => {
    const state = stack.at(-1);
    if (state && tag.local === "p" && tags.length === state.depth) {
      if (liftTemplate && state.templateColumn)
        state.p.hwpxAxisShift = (state.p.hwpxAxisShift ?? 0) + 8;
      const column = state.p.columns?.[0];
      if (
        state.horizontalSetup &&
        state.templateColumn &&
        state.p === paragraphs[0] &&
        state.p.columns?.length === 1 &&
        column?.columnCount === 1 &&
        column.direction === "LeftToRight" &&
        column.columnType === "Normal"
      )
        state.p.hwpxTextSetup = true;
      if (!state.p.text && state.contentControl)
        state.p.hasContentControl = true;
      state.p.charCount = state.position + 1;
      state.p.lines = normalizeLines(state.p.lines);
      stack.pop();
    } else if (state && tag.local === "t") state.inText = false;
    const active = tables.at(-1);
    if (active && tag.local === "tc" && tags.length === active.depth + 2) {
      if (active.cell && !active.cell.paragraphs.length) {
        const empty: Paragraph = {
          text: "",
          styleId: 0,
          paraShapeId: 0,
          breakFlags: 0,
          charOffsets: [],
          charShapes: [],
          children: [],
          lines: [
            {
              textStart: 0,
              verticalPos: 0,
              lineHeight: 1000,
              textHeight: 1000,
              baselineDistance: 850,
              lineSpacing: 600,
              columnStart: 0,
              segmentWidth: 0,
              tag: (1 << 17) | (1 << 18),
            },
          ],
        };
        active.owner.children.push(empty);
        active.cell.paragraphs.push(empty);
      }
      delete active.cell;
    }
    if (active && tag.local === "tbl" && tags.length === active.depth) {
      const t = active.table;

      if (
        active.rows === 1 &&
        t.zones.every(
          (z) =>
            z.startRow === t.rowCount - 1 &&
            z.endRow === z.startRow &&
            z.startCol <= z.endCol &&
            z.endCol < t.colCount,
        ) &&
        t.rowCount > 1 &&
        t.colCount > 0
      ) {
        let col = 0;
        for (const c of t.cells) {
          if (c.row !== t.rowCount - 1 || c.rowSpan !== 1 || c.col !== col) {
            col = -1;
            break;
          }
          col += c.colSpan;
        }
        if (col === t.colCount) {
          t.rowCount = 1;
          for (const c of t.cells) c.row = 0;
          for (const z of t.zones) {
            z.startRow = 0;
            z.endRow = 0;
          }
        }
      }
      let rows = active.rows;
      for (const c of t.cells) rows = Math.max(rows, c.row + c.rowSpan);
      if (t.cells.length) t.rowCount = Math.min(t.rowCount, rows);
      tables.pop();
    }
    tags.pop();
  });
  run();
  return { paragraphs, pageDef };
}
export function readHwpxText(data: Uint8Array) {
  return parseHwpxPackage(new XmlPackage(data));
}
export function parseHwpxPackage(
  zip: XmlPackage,
  visit?: (
    index: number,
    path: string,
    xml: string,
    section: TextSection,
  ) => void,
) {
  const hwp5 = "META-INF/rhwp-hwp5-origin";
  const hwp3 = zip.has("META-INF/rhwp-hwp3-origin");
  const paragraphAxis = (path: string) =>
    zip.has(path) && zip.read(path) === "2:paragraph-utf16";
  const liftTemplate =
    (hwp3 || zip.has(hwp5)) &&
    !paragraphAxis(hwp5) &&
    !(hwp3 && paragraphAxis("META-INF/rhwp-hwp3-paragraph-axis"));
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
  let physical = false;
  if (zip.has("version.xml")) {
    const version = xml(zip.read("version.xml"));
    let seen = false;
    version.parser.on("opentag", (t) => {
      if (seen || !t.attributes.xmlVersion) return;
      seen = true;
      const match = /^(\d+)\.(\d+)$/.exec(attr(t, "xmlVersion"));
      if (match) {
        const major = Number(match[1]),
          minor = Number(match[2]);
        physical =
          major <= 0xffffffff &&
          minor <= 0xffffffff &&
          (major > 1 || (major === 1 && minor >= 4));
      }
    });
    version.run();
  }
  const paraShapes: ParaShape[] = [];
  const tabDefs: TabDef[] = [];
  let tab: TabReader | undefined;
  let para: ParaReader | undefined;
  const header = xml(zip.read("Contents/header.xml"));
  const fonts = new FontReader();
  const styles: Style[] = [];
  let count = 0;
  const charShapes: CharShape[] = [];
  let shape: CharShape | undefined;
  header.parser.on("closetag", (t) => {
    tab?.close(t.local);
    if (t.local === "tabPr") tab = undefined;
    fonts.close(t.local);
    para?.close(t.local);
    if (t.local === "paraPr") para = undefined;
    if (t.local === "charPr") shape = undefined;
  });
  header.parser.on("opentag", (t) => {
    if (t.local === "tabPr") {
      tab = new TabReader(t);
      tabDefs.push(tab.def);
    } else tab?.open(t);
    fonts.open(t);
    if (t.local === "paraPr") para = new ParaReader(t, paraShapes, physical);
    else para?.open(t);
    if (t.local === "charPr") shape = openCharShape(t, charShapes);
    else if (shape) applyCharProperty(shape, t);
    if (t.local === "style") styles.push(parseNamedStyle(t));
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
  const fallback = paraShapes.length;
  function defaultShape() {
    if (fallback > 65535)
      throw new Error("No HWPX paragraph shape id available");
    if (paraShapes.length === fallback) {
      const p = new ParaShape();
      // Omitted paraPrIDRef uses the synthesized HWPX attr1 value 0x180.
      p.koreanBreakUnit = 1;
      p.lineSpacing = 160;
      paraShapes.push(p);
    }
    return fallback;
  }
  return {
    format: "hwpx" as const,
    metadata: {
      tabDefs,
      styles,
      charShapes,
      paraShapes,
      fontFaces: fonts.faces,
    },
    sections: paths.map((path, index) => {
      const source = zip.read(path, !!visit);
      const parsed = section(source, defaultShape, liftTemplate);
      visit?.(index, path, source, parsed);
      return parsed;
    }),
  };
}

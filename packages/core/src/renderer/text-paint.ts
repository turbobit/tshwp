import type { TextPage } from "./layout/text-pages.js";
function xml(s: string) {
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    if (
      (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13) ||
      (cp >= 0xd800 && cp <= 0xdfff) ||
      cp === 0xfffe ||
      cp === 0xffff
    )
      throw new Error("Invalid XML character");
  }
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
function familyName(name: string) {
  return (
    '"' +
    name.replace(
      /["\\\p{Cc}]/gu,
      (ch) => "\\" + ch.charCodeAt(0).toString(16) + " ",
    ) +
    '"'
  );
}
function color(value: number) {
  const n = value === 0xffffffff ? 0 : value;
  return (
    "#" +
    (((n & 255) << 16) | (n & 0xff00) | ((n >>> 16) & 255))
      .toString(16)
      .padStart(6, "0")
  );
}
function* paint(page: TextPage) {
  if (
    !(
      page.width > 0 &&
      page.height > 0 &&
      Number.isFinite(page.width) &&
      Number.isFinite(page.height)
    )
  )
    throw new RangeError("Invalid page dimensions");
  for (const row of page.lines)
    for (const g of row.line.glyphs) {
      const x = row.x + g.x,
        y = row.y + g.baseline;
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(g.fontSize) ||
        !Number.isFinite(g.ratio) ||
        g.ratio <= 0 ||
        g.fontSize < 0
      )
        throw new RangeError("Invalid glyph geometry");
      if (!g.fontSize || g.text === " " || g.text === "\u00a0") continue;
      yield {
        x,
        y,
        size: g.fontSize,
        advance: g.advance,
        ratio: g.ratio,
        text: g.text,
        color: color(g.shape.textColor),
        family: familyName(g.family),
        bold: g.shape.bold,
        italic: g.shape.italic,
      };
    }
}
export function renderTextPageSvg(page: TextPage) {
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${page.width}" height="${page.height}" viewBox="0 0 ${page.width} ${page.height}">`,
  ];
  const { x, y, width, height } = page.body;
  if (![x, y, width, height].every(Number.isFinite) || width < 0 || height < 0)
    throw new RangeError("Invalid body bounds");
  parts.push(
    `<defs><clipPath id="body"><rect x="${x}" y="${y}" width="${width}" height="${height}"/></clipPath></defs><rect width="100%" height="100%" fill="#ffffff"/><g clip-path="url(#body)">`,
  );
  for (const g of paint(page)) {
    const fit =
      /[A-Za-z0-9「」『』]/u.test(g.text) &&
      Number.isFinite(g.advance) &&
      g.advance > 0
        ? ` textLength="${(g.advance / (g.ratio > 0.0001 ? g.ratio : 1)).toFixed(4)}" lengthAdjust="spacingAndGlyphs"`
        : "";
    const coords =
      g.ratio === 1
        ? `x="${g.x}" y="${g.y}"`
        : `transform="translate(${g.x} ${g.y}) scale(${g.ratio} 1)"`;
    parts.push(
      `<text ${coords} font-family="${xml(g.family)}" font-size="${g.size}" fill="${g.color}"${fit}${g.bold ? ' font-weight="bold"' : ""}${g.italic ? ' font-style="italic"' : ""}>${xml(g.text)}</text>`,
    );
  }
  parts.push("</g></svg>");
  return parts.join("\n");
}
export interface CanvasTextTarget {
  beginPath(): void;
  rect(x: number, y: number, width: number, height: number): void;
  clip(): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  fillText(text: string, x: number, y: number): void;
  font: string;
  fillStyle: unknown;
  textAlign: string;
  textBaseline: string;
}
/** The host owns size, backdrop and density. Finish any pending path before painting. */
export function paintTextPageCanvas(page: TextPage, ctx: CanvasTextTarget) {
  const { x, y, width, height } = page.body;
  if (![x, y, width, height].every(Number.isFinite) || width < 0 || height < 0)
    throw new RangeError("Invalid body bounds");
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    ctx.beginPath();
    paintGlyphs(page, ctx);
  } finally {
    ctx.restore();
  }
}
function paintGlyphs(page: TextPage, ctx: CanvasTextTarget) {
  for (const g of paint(page)) {
    ctx.save();
    try {
      ctx.translate(g.x, g.y);
      ctx.scale(g.ratio, 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.font =
        (g.italic ? "italic " : "") +
        (g.bold ? "bold " : "") +
        g.size +
        "px " +
        g.family;
      ctx.fillStyle = g.color;
      ctx.fillText(g.text, 0, 0);
    } finally {
      ctx.restore();
    }
  }
}

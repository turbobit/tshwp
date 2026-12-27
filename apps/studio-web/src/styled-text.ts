import type { Row, TextStyle } from "./messages";

function cssColor(n: number) {
  const rgb = ((n & 255) << 16) | (n & 0xff00) | ((n >>> 16) & 255);
  return "#" + rgb.toString(16).padStart(6, "0");
}
function sizeEm(c: TextStyle | undefined) {
  return c && c.baseSize > 0
    ? c.fontSize > 0
      ? c.fontSize / 16
      : c.baseSize / 1200
    : 1;
}
function apply(span: HTMLElement, c: TextStyle, highlight: boolean) {
  const s = span.style;
  if (c.families.length)
    s.fontFamily = [
      ...c.families.map((name) => '"' + CSS.escape(name) + '"'),
      "sans-serif",
    ].join(", ");
  if (c.spacing) s.letterSpacing = c.spacing / 100 + "em";
  // WebKit clamps small relative sizes, including subscripts, to 9px.
  if (c.baseSize > 0)
    s.fontSize = `calc(var(--reader-scale, 1) * ${sizeEm(c) * 16}px)`;
  if (c.bold) s.fontWeight = "bold";
  if (c.italic) s.fontStyle = "italic";
  if (!highlight) {
    if (c.textColor !== 0xffffffff) s.color = cssColor(c.textColor);
    if (c.shadeColor !== 0xffffffff) s.backgroundColor = cssColor(c.shadeColor);
  }
  if (c.baseline && c.fontSize > 0)
    s.verticalAlign = -c.baseline / c.fontSize + "em";
  const lines = [];
  if (c.underlineType === "Bottom") lines.push("underline");
  if (c.underlineType === "Top") lines.push("overline");
  if (c.strikethrough || c.underlineType === "Center")
    lines.push("line-through");
  if (lines.length) s.textDecorationLine = lines.join(" ");
}
export function appendRow(
  p: HTMLElement,
  row: Row,
  match: { offset: number; length: number } | null,
) {
  const align = row.alignment;
  if (align)
    p.style.textAlign =
      align === "Left"
        ? "left"
        : align === "Right"
          ? "right"
          : align === "Center"
            ? "center"
            : "justify";
  const mark = match ? document.createElement("mark") : null;
  const from = match?.offset ?? -1,
    to = from + (match?.length ?? 0);
  for (const run of row.runs) {
    let i = run.start;
    while (i < run.end) {
      const inside = i >= from && i < to;
      const end = Math.min(run.end, i < from ? from : inside ? to : run.end);
      const target = inside && mark ? mark : p;
      if (target === mark && !mark.parentNode) p.append(mark);
      const chunk = row.text.slice(i, end);
      const gap = i === run.start ? run.leadingGap : undefined;
      if (run.style || gap) {
        const span = document.createElement("span");
        if (run.style) apply(span, run.style, inside);
        if (gap)
          span.style.marginInlineStart =
            gap / (1200 * sizeEm(run.style)) + "em";
        span.textContent = chunk;
        target.append(span);
      } else target.append(chunk);
      i = end;
    }
  }
}

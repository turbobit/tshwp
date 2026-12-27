import { fillTextLines } from "@tshwp/core";

/** Draw the embedded HWPX thumbnail. It uses the local browser's font and
 * is deliberately independent of the document's stored print coordinates. */
export function drawPreview(canvas: HTMLCanvasElement, text: string) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("미리보기를 만들 수 없습니다.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#172d50";
  ctx.font = '10px "Noto Sans KR", sans-serif';
  const widths = new Map<string, number>();
  const measure = (ch: string) => {
    const cached = widths.get(ch);
    if (cached !== undefined) return cached;
    const width = ctx.measureText(ch).width;
    widths.set(ch, width);
    return width;
  };
  const bottom = canvas.height - 28,
    step = 16;
  let y = 36;
  // Each paragraph occupies at least one line. Only the thumbnail is clipped.
  const visibleRows = 1 + Math.floor((bottom - y) / step);
  for (const paragraph of text.split("\n", visibleRows)) {
    // Stop measuring after the visible page plus a look-ahead line. Use
    // actual advances so wide characters and narrow text get the same space.
    const chars: string[] = [];
    const available = 224;
    const remaining = 1 + Math.floor((bottom - y) / step);
    let advance = 0;
    for (const ch of paragraph) {
      chars.push(ch);
      if (ch !== "\t") advance += measure(ch);
      if (advance > available * (remaining + 1)) break;
    }
    const lines = fillTextLines(
      chars.join(""),
      {
        widthPx: available,
        englishBreakUnit: 0,
        koreanBreakUnit: 1,
        defaultTabWidthPx: 32,
      },
      (token) => {
        if (token.kind === "tab") return { widthPx: 0, maxFontSizePx: 10 };
        const advancesPx = chars.slice(token.start, token.end).map(measure);
        return {
          widthPx: advancesPx.reduce((a, b) => a + b, 0),
          advancesPx,
          maxFontSizePx: 10,
        };
      },
    );
    for (const line of lines) {
      let x = 28;
      for (let i = line.start; i < line.end; ) {
        let j = i;
        while (j < line.end && chars[j] !== "\t") j++;
        const part = chars.slice(i, j).join("");
        if (part) {
          ctx.fillText(part, x, y);
          x += ctx.measureText(part).width;
        }
        if (j < line.end) x = 28 + (Math.floor((x - 28) / 32) + 1) * 32;
        i = j + 1;
      }
      y += step;
      if (y > bottom) return;
    }
  }
}

/** First-page text thumbnail, generated locally without opening external resources. */
export function textPreview(rows: readonly string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = 280;
  canvas.height = 396;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("미리보기를 만들 수 없습니다.");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#101828";
  ctx.font = '10px "Noto Sans KR", sans-serif';
  let y = 36;
  for (const row of rows) {
    let x = 28;
    for (const ch of row) {
      if (ch === "\n") {
        y += 16;
        x = 28;
      } else if (ch === "\t") x = 28 + (Math.floor((x - 28) / 32) + 1) * 32;
      else {
        const width = ctx.measureText(ch).width;
        if (x + width > 252) {
          x = 28;
          y += 16;
        }
        if (y > 368) break;
        ctx.fillText(ch, x, y);
        x += width;
      }
      if (y > 368) break;
    }
    y += 16;
    if (y > 368) break;
  }
  return canvas.toDataURL("image/png");
}

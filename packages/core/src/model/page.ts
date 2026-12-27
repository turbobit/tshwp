export class PageDef {
  width = 0;
  height = 0;
  marginLeft = 0;
  marginRight = 0;
  marginTop = 0;
  marginBottom = 0;
  marginHeader = 0;
  marginFooter = 0;
  marginGutter = 0;
  attr = 0;
  landscape = false;
  binding: "SingleSided" | "DuplexSided" | "TopFlip" = "SingleSided";
  static a4Default(): PageDef {
    return Object.assign(new PageDef(), {
      width: 59528,
      height: 84188,
      marginLeft: 8504,
      marginRight: 8504,
      marginTop: 5669,
      marginBottom: 4252,
      marginHeader: 4252,
      marginFooter: 4252,
    });
  }
}
export function layoutPaperSize(p: PageDef) {
  const usable = (n: number) => n > 0 && n <= 2147483647;
  if (!usable(p.width) || !usable(p.height))
    return { width: 59528, height: 84188 };
  return p.landscape
    ? { width: p.height, height: p.width }
    : { width: p.width, height: p.height };
}
export function pageAreas(p: PageDef, pageNumber = 1) {
  const { width, height } = layoutPaperSize(p);
  const mirror =
    p.binding === "DuplexSided" && pageNumber !== 0 && pageNumber % 2 === 0;
  const inner = Math.min(0xffffffff, p.marginLeft + p.marginGutter);
  let left = mirror ? p.marginRight : inner;
  let right = Math.max(0, width - (mirror ? inner : p.marginRight));
  let top = Math.min(0xffffffff, p.marginHeader + p.marginTop);
  let bottom = Math.max(0, height - p.marginFooter - p.marginBottom);
  if (bottom <= top) {
    top = Math.floor(height / 20);
    bottom = height - top;
  }
  if (right <= left) {
    left = Math.floor(width / 20);
    right = width - left;
  }
  return {
    header: { left, right, top: p.marginTop | 0, bottom: top },
    body: { left, right, top, bottom },
    footer: {
      left,
      right,
      top: bottom,
      bottom: Math.max(0, height - p.marginFooter),
    },
  };
}
export class ColumnDef {
  columnType: "Normal" | "Distribute" | "Parallel" = "Normal";
  direction: "LeftToRight" | "RightToLeft" | "Mirror" = "LeftToRight";
  columnCount = 0;
  sameWidth = false;
  spacing = 0;
  widths: number[] = [];
  gaps: number[] = [];
  proportionalWidths = false;
  separatorType = 0;
  separatorWidth = 0;
  separatorColor = 0;
}

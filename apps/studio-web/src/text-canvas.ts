import type { CanvasTextMetrics } from "@tshwp/core";

/** Prepare an opaque white paper page at 1 CSS pixel per backing pixel.
 * Read only the browser's empty viewport geometry, never any reference artwork.
 * Call after fonts have loaded. */
export function prepareTextCanvas({
  width,
  height,
}: {
  width: number;
  height: number;
}) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    throw new RangeError("Invalid paper dimensions");
  const viewport = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "svg",
  );
  viewport.setAttribute("width", String(width));
  viewport.setAttribute("height", String(height));
  viewport.setAttribute("viewBox", `0 0 ${width} ${height}`);
  viewport.style.cssText =
    "position:absolute;left:0;top:0;visibility:hidden;pointer-events:none";
  // Gecko reports the outer viewport transform on the root. Its children
  // include the viewBox scaling that actually positions the text.
  const layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  viewport.append(layer);
  document.body.append(viewport);
  let matrix: DOMMatrix | null;
  try {
    matrix = layer.getCTM();
  } finally {
    viewport.remove();
  }
  if (!matrix || !(matrix.a > 0 && matrix.d > 0))
    throw new Error("Missing SVG viewport transform");
  // Blink on Windows uses LCD text on opaque paper, grayscale on alpha surfaces.
  // Gecko uses grayscale in SVG even when the page is white.
  const blink = /\b(?:HeadlessChrome|Chrome|Chromium)\//.test(
    navigator.userAgent,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d", { alpha: !blink });
  if (!ctx) throw new Error("Missing 2D canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Blink paints SVG glyph origins without the fractional centering offset
  // of the outer viewport. Preserve the scale for subpixel positioning.
  ctx.transform(
    matrix.a,
    matrix.b,
    matrix.c,
    matrix.d,
    blink ? 0 : matrix.e,
    blink ? 0 : matrix.f,
  );
  // Blink stores layout widths in 1/64 CSS px and scales the raster font to the viewport.
  const metrics: CanvasTextMetrics = blink
    ? { fontScale: matrix.a, layoutUnitsPerPixel: 64 }
    : { fontScale: 1 };
  return { canvas, ctx, metrics };
}

// Static horizontal metrics. All offsets are relative to the supplied byte view.
import { latinPairAdjustment } from "./pairs.js";
type Lookup = (code: number) => number;
function region(view: DataView, offset: number, length: number) {
  if (offset < 0 || length < 0 || offset + length > view.byteLength)
    throw new RangeError("Invalid SFNT table range");
  return new DataView(view.buffer, view.byteOffset + offset, length);
}
function mapping(view: DataView, offset: number, format: number): Lookup {
  const long = format >= 12;
  const t = region(
    view,
    offset,
    long ? view.getUint32(offset + 4) : view.getUint16(offset + 2),
  );
  const count = long ? t.getUint32(12) : t.getUint16(6) / 2;
  if (
    !Number.isInteger(count) ||
    !count ||
    (long ? 16 + count * 12 : 16 + count * 8) > t.byteLength
  )
    throw new RangeError("Malformed cmap");
  return (code) => {
    if (!long && code > 65535) return 0;
    let lo = 0,
      hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const end = long ? t.getUint32(20 + 12 * mid) : t.getUint16(14 + 2 * mid);
      if (end < code) lo = mid + 1;
      else hi = mid;
    }
    if (lo === count) return 0;
    if (long) {
      const start = t.getUint32(16 + lo * 12);
      if (start > code) return 0;
      return t.getUint32(24 + lo * 12) + (format === 12 ? code - start : 0);
    }
    const start = t.getUint16(16 + count * 2 + lo * 2);
    if (code < start) return 0;
    const delta = t.getInt16(16 + count * 4 + lo * 2);
    const pos = 16 + count * 6 + lo * 2;
    const range = t.getUint16(pos);
    if (!range) return (code + delta) & 65535;
    const glyph = t.getUint16(pos + range + (code - start) * 2);
    return glyph ? (glyph + delta) & 65535 : 0;
  };
}
function unicodeMaps(table: DataView) {
  const maps: Lookup[] = [];
  const offsets = new Set<number>();
  for (let i = 0; i < table.getUint16(2); i++) {
    const p = 4 + i * 8;
    const platform = table.getUint16(p),
      encoding = table.getUint16(p + 2),
      offset = table.getUint32(p + 4);
    if (offsets.has(offset)) continue;
    const format = table.getUint16(offset);
    if (
      platform !== 0 &&
      !(
        platform === 3 &&
        (encoding === 1 ||
          (encoding === 10 && (format === 12 || format === 13)))
      )
    )
      continue;
    if (format !== 4 && format !== 12 && format !== 13) continue;
    maps.push(mapping(table, offset, format));
    offsets.add(offset);
  }
  if (!maps.length) throw new Error("Unsupported Unicode cmap");
  return maps;
}
export interface GlyphMetrics {
  glyphId: number;
  advanceEm: number;
  leftBearingEm: number;
}
export interface FontMetrics {
  readonly unitsPerEm: number;
  latinPairEm?: (left: number, right: number) => number;
  glyph(codePoint: number): GlyphMetrics | undefined;
}
/** Retains the input view. The caller must keep the font bytes immutable. */
export function readFontMetrics(bytes: Uint8Array, faceIndex = 0): FontMetrics {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const collection = view.getUint32(0) === 0x74746366;
  if (
    !Number.isInteger(faceIndex) ||
    faceIndex < 0 ||
    faceIndex >= (collection ? view.getUint32(8) : 1)
  )
    throw new RangeError("Invalid font face index");
  const start = collection ? view.getUint32(12 + 4 * faceIndex) : 0;
  const signature = view.getUint32(start);
  if (![0x10000, 0x4f54544f, 0x74727565].includes(signature))
    throw new Error("Unsupported SFNT signature");
  const tables = new Map<string, DataView>();
  for (let i = 0; i < view.getUint16(start + 4); i++) {
    const pos = start + 12 + 16 * i;
    const name = String.fromCharCode(
      view.getUint8(pos),
      view.getUint8(pos + 1),
      view.getUint8(pos + 2),
      view.getUint8(pos + 3),
    );
    if (name === "fvar") throw new Error("Variable font metrics unsupported");
    tables.set(
      name,
      region(view, view.getUint32(pos + 8), view.getUint32(pos + 12)),
    );
  }
  function table(name: string) {
    const result = tables.get(name);
    if (!result) throw new Error("Missing font table " + name);
    return result;
  }
  const unitsPerEm = table("head").getUint16(18);
  const glyphCount = table("maxp").getUint16(4);
  const count = table("hhea").getUint16(34);
  const hmtx = table("hmtx");
  if (
    unitsPerEm < 16 ||
    unitsPerEm > 16384 ||
    !count ||
    count > glyphCount ||
    2 * (glyphCount + count) > hmtx.byteLength
  )
    throw new RangeError("Malformed horizontal metrics");
  const maps = unicodeMaps(table("cmap"));
  const gpos = tables.get("GPOS");
  const latinPairEm =
    gpos && !tables.has("HJCT")
      ? latinPairAdjustment(gpos, unitsPerEm)
      : undefined;
  return {
    unitsPerEm,
    ...(latinPairEm ? { latinPairEm } : {}),
    glyph(code) {
      if (
        !Number.isInteger(code) ||
        code < 0 ||
        code > 0x10ffff ||
        (code >= 0xd800 && code <= 0xdfff)
      )
        return;
      for (const map of maps) {
        const id = map(code);
        if (id === 0) continue;
        if (id >= glyphCount) throw new RangeError("Invalid glyph index");
        const advance = hmtx.getUint16(Math.min(id, count - 1) * 4);
        const bearing = hmtx.getInt16(
          id < count ? id * 4 + 2 : count * 4 + (id - count) * 2,
        );
        return {
          glyphId: id,
          advanceEm: advance / unitsPerEm,
          leftBearingEm: bearing / unitsPerEm,
        };
      }
    },
  };
}

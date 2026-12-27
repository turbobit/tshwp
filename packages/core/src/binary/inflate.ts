import { Inflate } from "fflate/browser";

export class OutputLimitError extends RangeError {
  constructor(readonly limit: number) {
    super(`Decoded stream exceeds ${limit} bytes`);
  }
}
export const STREAM_BYTES = 256 * 1024 * 1024;
export const TOTAL_BYTES = 512 * 1024 * 1024;
export function inflateRaw(data: Uint8Array, limit: number): Uint8Array {
  if (!Number.isSafeInteger(limit) || limit < 0)
    throw new RangeError("Invalid output budget");
  if (!data.length) return new Uint8Array();
  // A zlib header can resemble an uncompressed block. fflate skips NLEN.
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (
    (view.getUint8(0) & 6) === 0 &&
    (data.length < 5 ||
      (view.getUint16(1, true) ^ view.getUint16(3, true)) !== 65535)
  )
    throw new Error("Invalid stored block size");
  const parts: Uint8Array[] = [];
  let total = 0;
  const decoder = new Inflate((part) => {
    if (part.length > limit - total) throw new OutputLimitError(limit);
    total += part.length;
    if (part.length) parts.push(part);
  });
  // Bound the transient allocation for highly compressible data.
  for (let i = 0; i < data.length; i += 4096)
    decoder.push(data.subarray(i, i + 4096), i + 4096 >= data.length);
  if (parts.length === 1 && parts[0]) return parts[0];
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

function adler32(bytes: Uint8Array) {
  let a = 1,
    b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return b * 65536 + a;
}
export function decodeHwpStream(
  bytes: Uint8Array,
  compressed: boolean,
  limit = STREAM_BYTES,
) {
  if (!Number.isSafeInteger(limit) || limit < 0)
    throw new RangeError("Invalid output budget");
  if (!compressed) {
    if (bytes.length > limit) throw new OutputLimitError(limit);
    return bytes;
  }
  try {
    return inflateRaw(bytes, limit);
  } catch (raw) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (
      bytes.length < 8 ||
      view.getUint16(0) % 31 !== 0 ||
      (view.getUint8(0) & 15) !== 8 ||
      view.getUint8(0) > 120 ||
      (view.getUint8(1) & 32) !== 0
    )
      throw raw;
    try {
      const out = inflateRaw(bytes.subarray(2, -4), limit);
      if (adler32(out) !== view.getUint32(bytes.length - 4))
        throw new Error("Invalid zlib checksum");
      return out;
    } catch (err) {
      throw raw instanceof OutputLimitError ? raw : err;
    }
  }
}

import { readHwpText } from "../parser/hwp/open.js";
import { readHwpxText } from "../parser/hwpx/reader.js";
export function readDocumentText(bytes: Uint8Array) {
  const signature =
    bytes.length >= 4
      ? new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0)
      : 0;
  if (signature === 0xd0cf11e0) return readHwpText(bytes);
  if (signature === 0x504b0304) return readHwpxText(bytes);
  throw new Error("Unsupported file format: expected HWP5 or HWPX");
}

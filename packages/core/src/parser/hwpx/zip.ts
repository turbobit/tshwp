import { strFromU8, strToU8 } from "fflate/browser";
import {
  inflateRaw,
  STREAM_BYTES,
  TOTAL_BYTES,
  OutputLimitError,
} from "../../binary/inflate.js";
interface Entry {
  offset: number;
  method: number;
  size: number;
  compressed: number;
  crc: number;
}
function check(ok: boolean, reason: string): asserts ok {
  if (!ok) throw new Error(`Invalid HWPX ZIP: ${reason}`);
}
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
export interface ZipMember extends Entry {
  name: string;
  directory: number;
  next: number;
}
export function checksum(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const b of data) crc = (crc >>> 8) ^ (table[(crc ^ b) & 255] ?? 0);
  return ~crc >>> 0;
}
/** Read only requested XML members. Never materialize paths on disk. */
export class XmlPackage {
  readonly #data: Uint8Array;
  readonly #view: DataView;
  readonly #members = new Map<string, Entry>();
  readonly #central: number;
  #remaining = TOTAL_BYTES;
  constructor(data: Uint8Array, visit?: true | ((entry: ZipMember) => void)) {
    this.#data = data;
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    this.#view = v;
    let end = data.length - 22;
    const first = Math.max(0, end - 65535);
    while (
      end >= first &&
      (v.getUint32(end, true) !== 0x06054b50 ||
        end + 22 + v.getUint16(end + 20, true) !== data.length)
    )
      end--;
    check(end >= first, "end record");
    check(v.getUint32(end + 4, true) === 0, "multi-disk");
    const count = v.getUint16(end + 10, true);
    check(count === v.getUint16(end + 8, true), "entry count");
    let p = v.getUint32(end + 16, true);
    this.#central = p;
    check(
      p + v.getUint32(end + 12, true) === end,
      "central directory or ZIP64",
    );
    for (let i = 0; i < count; i++) {
      check(
        p + 46 <= end && v.getUint32(p, true) === 0x02014b50,
        "directory entry",
      );
      const len = v.getUint16(p + 28, true);
      const next =
        p + 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      check(next <= end, "entry length");
      const name = strFromU8(data.subarray(p + 46, p + 46 + len));
      if (
        visit ||
        name === "version.xml" ||
        name === "META-INF/rhwp-hwp5-origin" ||
        name === "META-INF/rhwp-hwp3-origin" ||
        name === "META-INF/rhwp-hwp3-paragraph-axis" ||
        (name.startsWith("Contents/") && /\.(xml|hpf)$/i.test(name))
      ) {
        check(
          !name.includes("\\") &&
            !name.split("/").includes("..") &&
            !name.includes("\0") &&
            !this.#members.has(name),
          "ambiguous name",
        );
        check(!(v.getUint16(p + 8, true) & 1), "encrypted entry");
        const entry = {
          offset: v.getUint32(p + 42, true),
          method: v.getUint16(p + 10, true),
          size: v.getUint32(p + 24, true),
          compressed: v.getUint32(p + 20, true),
          crc: v.getUint32(p + 16, true),
        };
        this.#members.set(name, entry);
        if (typeof visit === "function")
          visit({ ...entry, name, directory: p, next });
      }
      p = next;
    }
    check(p === end, "directory length");
    check(
      this.#members.has("Contents/content.hpf") &&
        this.#members.has("Contents/header.xml"),
      "missing HWPX files",
    );
  }
  has(name: string) {
    return this.#members.has(name);
  }
  names() {
    return this.#members.keys();
  }
  get centralOffset() {
    return this.#central;
  }
  payloadOffset(name: string) {
    const entry = this.#members.get(name);
    if (!entry) throw new Error(`Missing HWPX member: ${name}`);
    const { offset: p, method, compressed } = entry;
    const v = this.#view;
    check(
      p + 30 <= this.#central && v.getUint32(p, true) === 0x04034b50,
      "local header",
    );
    check(
      v.getUint16(p + 8, true) === method && !(v.getUint16(p + 6, true) & 1),
      "method or encryption",
    );
    const len = v.getUint16(p + 26, true);
    const start = p + 30 + len + v.getUint16(p + 28, true);
    check(
      start + compressed <= this.#central &&
        strFromU8(this.#data.subarray(p + 30, p + 30 + len)) === name,
      "local content",
    );
    return start;
  }
  read(name: string, requireLossless = false) {
    const start = this.payloadOffset(name);
    const entry = this.#members.get(name);
    if (!entry) throw new Error("Missing HWPX member: " + name);
    const { size, compressed, method, crc } = entry;
    const limit = Math.min(STREAM_BYTES, this.#remaining);
    if (size > limit) throw new OutputLimitError(limit);
    check(method === 0 || method === 8, "compression");
    const raw = this.#data.subarray(start, start + compressed);
    const decoded = method === 0 ? raw : inflateRaw(raw, size);
    check(decoded.length === size && checksum(decoded) === crc, "size or CRC");
    this.#remaining -= size;
    const text = strFromU8(decoded);
    if (requireLossless) {
      const encoded = strToU8(text);
      check(
        encoded.length === decoded.length &&
          encoded.every((byte, i) => byte === decoded[i]),
        "non-roundtripping XML encoding",
      );
    }
    return text;
  }
}

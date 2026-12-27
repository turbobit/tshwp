import { deflateSync } from "fflate/browser";
import { XmlPackage, checksum, type ZipMember } from "../../parser/hwpx/zip.js";

function requireFormat(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Error("Cannot update HWPX: " + message);
}

/** Rewrite only the requested ZIP32 streams. Opaque members keep their
 * compressed bytes, local headers and descriptors, including binary assets.
 * No filenames are resolved on the host filesystem. */
export function replaceMembers(
  input: Uint8Array,
  replacements: ReadonlyMap<string, Uint8Array>,
) {
  const entries: ZipMember[] = [];
  const archive = new XmlPackage(input, (entry) => entries.push(entry));
  if (!replacements.size) return new Uint8Array(input);
  const v = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const central = archive.centralOffset;
  const directory = new Uint8Array(input.subarray(central));
  const d = new DataView(directory.buffer);
  const last = entries.at(-1);
  if (!last) throw new Error("Empty archive");
  const endRecord = last.next - central;
  entries.sort((a, b) => a.offset - b.offset);
  requireFormat(entries[0]?.offset === 0, "prefixed archive");
  const parts: Uint8Array[] = [];
  let offset = 0,
    updates = 0;
  for (const [i, entry] of entries.entries()) {
    const { name, offset: start, method, compressed } = entry;
    requireFormat(!/^META-INF\/.*signature/i.test(name), "signed archive");
    const end = entries[i + 1]?.offset ?? central;
    const payload = archive.payloadOffset(name);
    const dir = entry.directory - central;
    const flags = v.getUint16(start + 6, true);
    requireFormat(
      // fflate streaming ZIP sets the descriptor flag only on the local record.
      (flags & ~8) === (d.getUint16(dir + 8, true) & ~8) &&
        d.getUint16(dir + 34, true) === 0,
      "inconsistent ZIP flags",
    );
    requireFormat(payload + compressed <= end, "overlapping ZIP streams");
    requireFormat(offset < 0xffffffff, "ZIP64 required");
    d.setUint32(dir + 42, offset, true);
    const replacement = replacements.get(name);
    if (!replacement) {
      parts.push(input.subarray(start, end));
      offset += end - start;
      continue;
    }
    requireFormat(method === 0 || method === 8, "unsupported compression");
    // Stream writers can put CRC and sizes after the payload. Validate
    // either descriptor form, then emit a normal sized local header.
    const trailer = end - (payload + compressed);
    const descriptor = (flags & 8) !== 0;
    requireFormat(
      descriptor
        ? trailer === 12 ||
            (trailer === 16 && v.getUint32(end - 16, true) === 0x08074b50)
        : trailer === 0,
      "unrecognized stream trailer",
    );
    const sizes = descriptor ? end - 12 : start + 14;
    requireFormat(
      v.getUint32(sizes, true) === entry.crc &&
        v.getUint32(sizes + 4, true) === compressed &&
        v.getUint32(sizes + 8, true) === entry.size,
      "inconsistent ZIP sizes",
    );
    const raw = method === 0 ? replacement : deflateSync(replacement);
    requireFormat(
      raw.length < 0xffffffff && replacement.length < 0xffffffff,
      "ZIP64 required",
    );
    const header = new Uint8Array(input.subarray(start, payload));
    const local = new DataView(header.buffer);
    local.setUint16(6, flags & ~8, true);
    d.setUint16(dir + 8, flags & ~8, true);
    const crc = checksum(replacement);
    for (const [view, pos] of [
      [local, 14],
      [d, dir + 16],
    ] as const) {
      view.setUint32(pos, crc, true);
      view.setUint32(pos + 4, raw.length, true);
      view.setUint32(pos + 8, replacement.length, true);
    }
    parts.push(header, raw);
    offset += header.length + raw.length;
    updates++;
  }
  requireFormat(updates === replacements.size, "missing member");
  requireFormat(offset < 0xffffffff, "ZIP64 required");
  d.setUint32(endRecord + 16, offset, true);
  const result = new Uint8Array(offset + directory.length);
  let cursor = 0;
  for (const part of parts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  result.set(directory, cursor);
  return result;
}

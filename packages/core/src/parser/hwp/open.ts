import {
  decodeHwpStream,
  STREAM_BYTES,
  TOTAL_BYTES,
} from "../../binary/inflate.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { CfbReader } from "../../cfb/reader.js";
import { parseBodyTextSection } from "./body-text.js";
import { readDocInfoMetadata } from "./doc-info.js";
import { parseFileHeader } from "./header.js";

// #8939. A missing or damaged auxiliary stream leaves Hancom line flags in effect.
function sectionMarkers(cfb: CfbReader) {
  const path = "RhwpLineSegTags";
  if (!cfb.hasStream(path)) return;
  try {
    const bytes = cfb.readStream(path, 65536);
    if (
      bytes.length >= 40 &&
      (bytes.length - 8) % 32 === 0 &&
      String.fromCharCode(...bytes.subarray(0, 8)) === "RHWPLT01"
    )
      return bytes.subarray(8);
  } catch {
    return;
  }
}
function matches(markers: Uint8Array, bytes: Uint8Array) {
  const hash = sha256(bytes);
  for (let offset = 0; offset < markers.length; offset += 32) {
    if (hash.every((v, i) => v === markers[offset + i])) return true;
  }
  return false;
}
/** Structural text projection. Does not reconstruct object placement or page layout. */
export function readHwpText(data: Uint8Array) {
  const cfb = new CfbReader(data);
  const header = parseFileHeader(cfb.readFileHeader());
  const { flags } = header;
  if (
    flags.encrypted ||
    flags.distribution ||
    flags.drm ||
    flags.publicKeyEncrypted
  )
    throw new Error("Protected HWP documents are unsupported");
  let remaining = TOTAL_BYTES;
  function decode(path: string) {
    const result = decodeHwpStream(
      cfb.readStream(path, STREAM_BYTES + 1048576),
      flags.compressed,
      Math.min(STREAM_BYTES, remaining),
    );
    remaining -= result.length;
    return result;
  }
  const metadata = readDocInfoMetadata(decode("DocInfo"));
  const sections = [];
  const markers = sectionMarkers(cfb);
  for (let i = 0; ; i++) {
    const name = `Section${i}`;
    const body = `BodyText/${name}`;
    const path = cfb.hasStream(body) ? body : cfb.hasStream(name) ? name : null;
    if (!path) {
      if (cfb.hasStream(`ViewText/${name}`))
        throw new Error("Unsupported ViewText section");
      break;
    }
    const bytes = decode(path);
    sections.push(
      parseBodyTextSection(bytes, !!markers && matches(markers, bytes)),
    );
  }
  if (
    !sections.length ||
    sections.length < (metadata.properties?.sectionCount ?? 0)
  )
    throw new Error("Missing HWP body section");
  return { format: "hwp" as const, header, metadata, sections };
}

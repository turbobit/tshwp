import {
  decodeHwpStream,
  STREAM_BYTES,
  TOTAL_BYTES,
} from "../../binary/inflate.js";
import { CfbReader } from "../../cfb/reader.js";
import { parseBodyTextSection } from "./body-text.js";
import { readDocInfoMetadata } from "./doc-info.js";
import { parseFileHeader } from "./header.js";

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
  for (let i = 0; ; i++) {
    const name = `Section${i}`;
    const body = `BodyText/${name}`;
    const path = cfb.hasStream(body) ? body : cfb.hasStream(name) ? name : null;
    if (!path) {
      if (cfb.hasStream(`ViewText/${name}`))
        throw new Error("Unsupported ViewText section");
      break;
    }
    sections.push(parseBodyTextSection(decode(path)));
  }
  if (
    !sections.length ||
    sections.length < (metadata.properties?.sectionCount ?? 0)
  )
    throw new Error("Missing HWP body section");
  return { format: "hwp" as const, header, metadata, sections };
}

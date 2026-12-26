import { ByteReader } from "../../binary/byte-reader.js";
export interface HwpRecord {
  tagId: number;
  level: number;
  size: number;
  data: Uint8Array;
}
export class RecordEofError extends RangeError {
  constructor(
    readonly tagId: number,
    readonly expected: number,
    readonly available: number,
  ) {
    super(
      `Truncated record ${tagId}: expected ${expected}, available ${available}`,
    );
  }
}
const TAG_BEGIN = 16;
function header(reader: ByteReader) {
  const word = reader.readU32();
  const shortSize = word >>> 20;
  return {
    tagId: word & 1023,
    level: (word >>> 10) & 1023,
    size: shortSize === 4095 ? reader.readU32() : shortSize,
  };
}

// Replay only confirmed padding ranges. Keep offsets instead of a queue of payloads.
function* reserved(reader: ByteReader, start: number, end: number) {
  reader.setPosition(start);
  while (reader.position() < end) {
    const h = header(reader);
    yield { ...h, data: reader.readBytes(h.size) };
  }
}

/** Keep the input unchanged during iteration. Returned records own their bytes. */
export function* iterateRecords(data: Uint8Array): Generator<HwpRecord> {
  const reader = new ByteReader(data);
  let seenValid = false;
  let pending: number | undefined;
  while (reader.remaining() >= 4) {
    const start = reader.position();
    const h = header(reader);
    if (h.size > reader.remaining()) {
      // rhwp #9030: only discard trailing reserved tags after a real record.
      if (h.tagId < TAG_BEGIN && seenValid) return;
      throw new RecordEofError(h.tagId, h.size, reader.remaining());
    }
    if (h.tagId < TAG_BEGIN && seenValid) {
      pending ??= start;
      reader.skip(h.size);
      continue;
    }
    if (pending !== undefined) {
      const payload = reader.position();
      yield* reserved(reader, pending, start);
      reader.setPosition(payload);
      pending = undefined;
    }
    if (h.tagId >= TAG_BEGIN) seenValid = true;
    yield { ...h, data: reader.readBytes(h.size) };
  }
  if (pending !== undefined)
    yield* reserved(reader, pending, reader.position());
}
export function readRecords(data: Uint8Array): HwpRecord[] {
  return Array.from(iterateRecords(data));
}

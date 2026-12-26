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
export function readRecords(
  data: Uint8Array,
  maxRecords = 1_000_000,
): HwpRecord[] {
  if (!Number.isSafeInteger(maxRecords) || maxRecords < 0)
    throw new RangeError("Invalid record limit");
  const reader = new ByteReader(data);
  const records: HwpRecord[] = [];
  let validEnd = 0;
  while (reader.remaining() >= 4) {
    const word = reader.readU32();
    const tagId = word & 1023,
      level = (word >>> 10) & 1023;
    const shortSize = word >>> 20;
    const size = shortSize === 4095 ? reader.readU32() : shortSize;
    if (size > reader.remaining()) {
      // rhwp #9030: only discard reserved padding after a real record.
      if (tagId < TAG_BEGIN && validEnd > 0) {
        records.length = validEnd;
        break;
      }
      throw new RecordEofError(tagId, size, reader.remaining());
    }
    if (records.length >= maxRecords)
      throw new RangeError("Record count limit exceeded");
    records.push({ tagId, level, size, data: reader.readBytes(size) });
    if (tagId >= TAG_BEGIN) validEnd = records.length;
  }
  return records;
}

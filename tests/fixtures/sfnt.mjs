// A minimal font directory with shared final advance and negative bearings.
export function font(format = 12, collection = false) {
  const data = Buffer.alloc(360, 0).subarray(9);
  const start = collection ? 16 : 0;
  if (collection) {
    data.write("ttcf");
    data.writeUInt32BE(1, 8);
    data.writeUInt32BE(start, 12);
  }
  data.writeUInt32BE(65536, start);
  data.writeUInt16BE(5, start + 4);
  for (const [i, [name, offset, length]] of [
    ["head", 110, 20],
    ["maxp", 130, 6],
    ["hhea", 136, 36],
    ["hmtx", 172, 10],
    ["cmap", 182, 60],
  ].entries()) {
    const pos = start + 12 + i * 16;
    data.write(name, pos);
    data.writeUInt32BE(offset, pos + 8);
    data.writeUInt32BE(length, pos + 12);
  }
  data.writeUInt16BE(1000, 128);
  data.writeUInt16BE(3, 134);
  data.writeUInt16BE(2, 170);
  data.writeUInt16BE(600, 176);
  data.writeInt16BE(-50, 180);
  data.writeUInt16BE(1, 184);
  data.writeUInt32BE(12, 190);
  const sub = data.subarray(194);
  sub.writeUInt16BE(format);
  if (format === 4) {
    sub.writeUInt16BE(26, 2);
    sub.writeUInt16BE(2, 6);
    sub.writeUInt16BE(65, 14);
    sub.writeUInt16BE(65, 18);
    sub.writeUInt16BE(1, 20);
    sub.writeUInt16BE(2, 22);
    sub.writeUInt16BE(1, 24);
  } else {
    sub.writeUInt32BE(28, 4);
    sub.writeUInt32BE(1, 12);
    sub.writeUInt32BE(0x1f600, 16);
    sub.writeUInt32BE(0x1f601, 20);
    sub.writeUInt32BE(format === 12 ? 1 : 2, 24);
  }
  return data;
}

import { ByteReader } from "../binary/byte-reader.js";

const FREE = 0xffffffff,
  END = 0xfffffffe;
const MAGIC = [208, 207, 17, 224, 161, 177, 26, 225];
function valid(ok: boolean, reason: string): asserts ok {
  if (!ok) throw new RangeError(`Invalid CFB: ${reason}`);
}

/** Read-only CFB. Input is borrowed for the lifetime of this reader. */
export class CfbReader {
  readonly #data: Uint8Array;
  readonly #width: number;
  readonly #fat: DataView[] = [];
  readonly #miniFat: DataView[] = [];
  readonly #directory: DataView[] = [];
  readonly #rootChain: number[] = [];
  readonly #rootSize: number;

  constructor(data: Uint8Array) {
    this.#data = data;
    valid(data.length >= 512 && MAGIC.every((b, i) => data[i] === b), "header");
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const u32 = (p: number) => view.getUint32(p, true);
    const shift = view.getUint16(30, true);
    valid(
      view.getUint16(28, true) === 0xfffe &&
        (shift === 9 || shift === 12) &&
        view.getUint16(32, true) === 6 &&
        u32(56) === 4096,
      "geometry",
    );
    this.#width = 2 ** shift;
    const count = u32(44);
    const seen = new Set<number>();
    const addFat = (id: number) => {
      if (id === FREE || this.#fat.length === count) return;
      valid(!seen.has(id), "duplicate FAT sector");
      seen.add(id);
      this.#fat.push(this.#sector(id));
    };
    for (let p = 76; p < 512; p += 4) addFat(u32(p));
    let next = u32(68);
    for (let i = 0; i < u32(72); i++) {
      valid(!seen.has(next), "cyclic DIFAT");
      seen.add(next);
      const d = this.#sector(next);
      for (let p = 0; p < this.#width - 4; p += 4) addFat(d.getUint32(p, true));
      next = d.getUint32(this.#width - 4, true);
    }
    valid(this.#fat.length === count, "FAT count");
    for (const id of this.#chain(u32(48), false))
      this.#directory.push(this.#sector(id));
    const root = this.#entry(0);
    valid(root.getUint8(66) === 5, "root");
    this.#rootSize = this.#size(root);
    if (this.#rootSize) {
      for (const id of this.#chain(root.getUint32(116, true), false))
        this.#rootChain.push(id);
      valid(
        this.#rootChain.length === Math.ceil(this.#rootSize / this.#width),
        "root chain",
      );
    }
    if (u32(64)) {
      for (const id of this.#chain(u32(60), false))
        this.#miniFat.push(this.#sector(id));
      valid(this.#miniFat.length === u32(64), "mini FAT count");
    }
  }
  #sector(id: number) {
    const offset = (id + 1) * this.#width;
    valid(offset + this.#width <= this.#data.length, "sector bounds");
    return new DataView(
      this.#data.buffer,
      this.#data.byteOffset + offset,
      this.#width,
    );
  }
  *#chain(start: number, mini: boolean) {
    const fat = mini ? this.#miniFat : this.#fat;
    const seen = new Set<number>();
    let id = start;
    const per = this.#width / 4;
    while (id !== END) {
      const table = fat[Math.floor(id / per)];
      valid(table !== undefined && !seen.has(id), "allocation chain");
      valid(
        mini
          ? id * 64 < this.#rootSize
          : (id + 2) * this.#width <= this.#data.length,
        "chain bounds",
      );
      seen.add(id);
      yield id;
      id = table.getUint32((id % per) * 4, true);
    }
  }
  #entry(id: number) {
    const page = this.#directory[Math.floor((id * 128) / this.#width)];
    valid(page !== undefined, "directory index");
    return new DataView(
      page.buffer,
      page.byteOffset + ((id * 128) % this.#width),
      128,
    );
  }
  #size(entry: DataView) {
    const size =
      this.#width === 512
        ? entry.getUint32(120, true)
        : Number(entry.getBigUint64(120, true));
    valid(size <= this.#data.length, "stream size");
    return size;
  }
  #child(parent: DataView, name: string) {
    const stack = [parent.getUint32(76, true)];
    const seen = new Set<number>();
    const key = name.toUpperCase();
    while (stack.length) {
      const id = stack.pop();
      if (id === FREE || id === undefined) continue;
      valid(!seen.has(id), "directory cycle");
      seen.add(id);
      const entry = this.#entry(id);
      const n = entry.getUint16(64, true);
      valid(n >= 2 && n <= 64 && n % 2 === 0, "directory name");
      const r = new ByteReader(
        new Uint8Array(entry.buffer, entry.byteOffset, n),
      );
      if (r.readUtf16String(n / 2 - 1).toUpperCase() === key) return entry;
      stack.push(entry.getUint32(68, true), entry.getUint32(72, true));
    }
    return undefined;
  }
  #lookup(path: string) {
    let entry = this.#entry(0);
    for (const part of path.split("/").filter(Boolean)) {
      valid([1, 5].includes(entry.getUint8(66)), "storage");
      const child = this.#child(entry, part);
      if (!child) return undefined;
      entry = child;
    }
    return entry;
  }
  hasStream(path: string) {
    return this.#lookup(path)?.getUint8(66) === 2;
  }
  readStream(path: string, maxBytes = Number.MAX_SAFE_INTEGER) {
    const entry = this.#lookup(path);
    if (!entry) throw new Error(`CFB stream not found: ${path}`);
    valid(entry.getUint8(66) === 2, "stream");
    const size = this.#size(entry);
    if (!Number.isSafeInteger(maxBytes) || size > maxBytes)
      throw new RangeError("CFB stream exceeds input budget");
    if (!size) return new Uint8Array();
    const mini = size < 4096;
    const unit = mini ? 64 : this.#width;
    const start = entry.getUint32(116, true);
    // Validate the entire chain before allocating the output.
    const ids = Array.from(this.#chain(start, mini));
    valid(ids.length === Math.ceil(size / unit), "stream chain");
    const out = new Uint8Array(size);
    let pos = 0;
    for (const id of ids) {
      const sector = mini
        ? this.#rootChain[Math.floor((id * 64) / this.#width)]
        : id;
      valid(sector !== undefined, "mini stream");
      const offset =
        (sector + 1) * this.#width + (mini ? (id * 64) % this.#width : 0);
      const n = Math.min(size - pos, unit);
      valid(!mini || id * 64 + n <= this.#rootSize, "mini sector bounds");
      out.set(this.#data.subarray(offset, offset + n), pos);
      pos += n;
    }
    return out;
  }
  readFileHeader() {
    return this.readStream("/FileHeader");
  }
}

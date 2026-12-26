function checkCount(n: number) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError("Invalid byte count or offset");
}

/** Borrows the input. Returned byte arrays are independent copies. */
export class ByteReader {
  readonly #view: DataView;
  #pos = 0;
  constructor(data: Uint8Array) {
    this.#view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }
  position() {
    return this.#pos;
  }
  remaining() {
    return Math.max(0, this.#view.byteLength - this.#pos);
  }
  isEmpty() {
    return this.remaining() === 0;
  }
  setPosition(pos: number) {
    checkCount(pos);
    this.#pos = pos;
  }
  skip(n: number) {
    checkCount(n);
    if (n > this.#view.byteLength - this.#pos)
      throw new RangeError("Skip past end");
    this.#pos += n;
  }
  // Cursor::read_exact consumes the available suffix even on failure.
  #take(n: number) {
    const start = this.#pos;
    if (n > this.remaining()) {
      this.#pos = this.#view.byteLength;
      throw new RangeError("Unexpected EOF");
    }
    this.#pos += n;
    return start;
  }
  readU8() {
    return this.#view.getUint8(this.#take(1));
  }
  readI8() {
    return this.#view.getInt8(this.#take(1));
  }
  readU16() {
    return this.#view.getUint16(this.#take(2), true);
  }
  readI16() {
    return this.#view.getInt16(this.#take(2), true);
  }
  readU32() {
    return this.#view.getUint32(this.#take(4), true);
  }
  readI32() {
    return this.#view.getInt32(this.#take(4), true);
  }
  readI64() {
    return this.#view.getBigInt64(this.#take(8), true);
  }
  readColorRef() {
    return this.readU32();
  }
  readBytes(n: number) {
    checkCount(n);
    if (n === 0) return new Uint8Array(0);
    const offset = this.#take(n);
    return new Uint8Array(
      this.#view.buffer,
      this.#view.byteOffset + offset,
      n,
    ).slice();
  }
  readRemaining() {
    return this.readBytes(this.remaining());
  }
  readHwpString() {
    return this.readUtf16String(this.readU16());
  }
  readUtf16String(count: number) {
    checkCount(count);
    const start = this.#take(count * 2);
    let result = "";
    // Preserve the initial BOM and NUL. Replace isolated surrogates like from_utf16_lossy.
    for (let p = start; p < this.#pos; p += 2) {
      const unit = this.#view.getUint16(p, true);
      if (unit < 0xd800 || unit > 0xdfff) {
        result += String.fromCharCode(unit);
        continue;
      }
      if (unit < 0xdc00 && p + 2 < this.#pos) {
        const next = this.#view.getUint16(p + 2, true);
        if (next >= 0xdc00 && next <= 0xdfff) {
          result += String.fromCharCode(unit, next);
          p += 2;
          continue;
        }
      }
      result += "\ufffd";
    }
    return result;
  }
}

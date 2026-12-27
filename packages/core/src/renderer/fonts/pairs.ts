// Latin default language, horizontal PairPos XAdvance only. Decline the whole
// feature if a selected lookup requires contextual shaping or glyph placement.
type Pair = (left: number, right: number) => number | undefined;
function search(count: number, key: number, at: (i: number) => number) {
  let lo = 0,
    hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (at(mid) <= key) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
export function latinPairAdjustment(view: DataView, units: number) {
  const u = (offset: number) => view.getUint16(offset);
  const sub = (base: number, at: number) => base + u(base + at);
  function record(base: number, name: string) {
    for (let i = 0; i < u(base); i++) {
      const pos = base + 2 + i * 6;
      if (view.getUint32(pos) === tag(name)) return base + u(pos + 4);
    }
  }
  function tag(text: string) {
    return (
      text.charCodeAt(0) * 16777216 +
      text.charCodeAt(1) * 65536 +
      text.charCodeAt(2) * 256 +
      text.charCodeAt(3)
    );
  }
  function ranges(base: number, coverage: boolean) {
    const format = u(base),
      count = u(base + 2),
      missing = coverage ? -1 : 0;
    if (format === 1) {
      if (!coverage)
        return (id: number) => {
          const i = id - count;
          return i >= 0 && i < u(base + 4) ? u(base + 6 + 2 * i) : 0;
        };
      const get = (i: number) => u(base + 4 + i * 2);
      return (id: number) => {
        const i = search(count, id, get);
        return i >= 0 && get(i) === id ? i : -1;
      };
    }
    if (format !== 2) throw new RangeError("Unsupported GPOS range");
    return (id: number) => {
      const i = search(count, id, (i) => u(base + 4 + i * 6));
      const pos = base + 4 + i * 6;
      if (i < 0 || u(pos + 2) < id) return missing;
      return u(pos + 4) + (coverage ? id - u(pos) : 0);
    };
  }
  function pairs(base: number): Pair | undefined {
    if (u(base + 4) !== 4 || u(base + 6) !== 0) return;
    const coverage = ranges(sub(base, 2), true);
    if (u(base) === 1)
      return (left, right) => {
        const i = coverage(left);
        if (i < 0 || i >= u(base + 8)) return;
        const list = sub(base, 10 + 2 * i);
        const get = (j: number) => u(list + 2 + j * 4);
        const j = search(u(list), right, get);
        if (j >= 0 && get(j) === right) return view.getInt16(list + 4 + j * 4);
      };
    if (u(base) !== 2) return;
    const first = ranges(sub(base, 8), false),
      second = ranges(sub(base, 10), false);
    const rows = u(base + 12),
      cols = u(base + 14);
    return (left, right) => {
      if (coverage(left) < 0) return;
      const i = first(left),
        j = second(right);
      if (i < rows && j < cols)
        return view.getInt16(base + 16 + 2 * (i * cols + j));
    };
  }
  if (u(0) !== 1) return;
  const script = record(u(4), "latn") ?? record(u(4), "DFLT");
  if (!script || !u(script)) return;
  const lang = sub(script, 0),
    features = u(6),
    list = u(8);
  const indices = new Set<number>();
  for (let i = 0; i < u(lang + 4); i++) {
    const idx = u(lang + 6 + i * 2);
    if (idx >= u(features)) return;
    const pos = features + 2 + idx * 6;
    if (view.getUint32(pos) !== tag("kern")) continue;
    const feature = features + u(pos + 4);
    for (let j = 0; j < u(feature + 2); j++)
      indices.add(u(feature + 4 + 2 * j));
  }
  const lookups: Pair[][] = [];
  for (const index of indices) {
    if (index >= u(list)) return;
    const lookup = sub(list, 2 + index * 2);
    if (u(lookup) !== 2 || u(lookup + 2) !== 0) return;
    const tables: Pair[] = [];
    for (let i = 0; i < u(lookup + 4); i++) {
      const pair = pairs(sub(lookup, 6 + i * 2));
      if (!pair) return;
      tables.push(pair);
    }
    lookups.push(tables);
  }
  if (!lookups.length) return;
  return (left: number, right: number) => {
    let total = 0;
    for (const lookup of lookups)
      for (const pair of lookup) {
        const value = pair(left, right);
        if (value !== undefined) {
          total += value;
          break;
        }
      }
    return total / units;
  };
}

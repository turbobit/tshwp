import { ByteReader } from "../../packages/core/dist/index.js";
const bytes = Uint8Array.from({ length: 65536 }, (_, i) => i);
function scan() {
  const r = new ByteReader(bytes);
  let sum = 0;
  while (!r.isEmpty()) sum = (sum + r.readU32()) >>> 0;
  return sum;
}
for (let i = 0; i < 20; i++) scan();
const start = performance.now();
let sum = 0;
for (let i = 0; i < 1000; i++) sum += scan();
console.log({
  node: process.version,
  bytes: bytes.length * 1000,
  ms: performance.now() - start,
  sum,
  peakKiB: process.resourceUsage().maxRSS,
});

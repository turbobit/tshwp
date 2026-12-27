// Ported from rhwp renderer/hancom_pua.rs, layout/paragraph_layout.rs and parser/tags.rs (MIT).
const aliases = new Set([
  0xa0e1, 0xa12b, 0xa289, 0xa28a, 0xa291, 0xa292, 0xa293, 0xa294, 0xa295,
  0xa296, 0xa297, 0xa298, 0xa299, 0xa29a, 0xa29b, 0xa2b1, 0xa2b2, 0xa2b3,
  0xa2b4, 0xa2b5, 0xa2b6, 0xa2b7, 0xa2b8, 0xa2b9, 0xa2ba, 0xa2bb, 0xa2bc,
  0xa2bd, 0xa2be, 0xa2bf, 0xa2c0, 0xa2c3, 0xa2c4, 0xa2c5, 0xa2c6, 0xa2c7,
  0xa2c8, 0xa2c9, 0xa2ca, 0xa2cb, 0xa2cc, 0xa2fc, 0xa3c5, 0xa807, 0xa80a,
  0xa80e, 0xa80f, 0xa810, 0xa81a, 0xa832, 0xa852, 0xa853, 0xa854, 0xa855,
]);
const symbols = new Map<number, string>([
  [0xf0090, "✺"],
  [0xf00da, "예"],
  [0xf012b, "(인)"],
  [0xf0288, "⓪"],
  [0xf0289, "①"],
  [0xf028a, "②"],
  [0xf028c, "④"],
  [0xf028d, "⑤"],
  [0xf028e, "⑥"],
  [0xf028f, "⑦"],
  [0xf0290, "⑧"],
  [0xf0291, "⑨"],
  [0xf02ec, "◇"],
  [0xf02fb, "▸"],
  [0xf02fc, "►"],
  [0xf031c, "■"],
  [0xf03a0, "↵"],
  [0xf03a7, "⊟"],
  [0xf03a8, "⊞"],
  [0xf03c5, "□"],
  [0xf03da, "□"],
  [0xf03ef, "한"],
  [0xf03f0, "글"],
  [0xf03f1, "과"],
  [0xf03f2, "컴"],
  [0xf03f3, "퓨"],
  [0xf03f4, "터"],
  [0xf03ff, "□"],
  [0xf0806, "┌"],
  [0xf0807, "┬"],
  [0xf0808, "┐"],
  [0xf080c, "└"],
  [0xf080e, "┘"],
  [0xf0810, "│"],
  [0xf081c, "┈"],
  [0xf0832, "═"],
  [0xf0848, "━"],
  [0xf0852, "“"],
  [0xf0853, "”"],
  [0xf003b, "↓"],
  [0xf02ef, "·"],
  [0xf0854, "『"],
  [0xf0855, "』"],
  [0xf080f, "─"],
  [0xf0811, "┌"],
  [0xf0812, "┬"],
  [0xf0813, "┐"],
  [0xf0814, "├"],
  [0xf0815, "┼"],
  [0xf0816, "┤"],
  [0xf0817, "└"],
  [0xf0818, "┴"],
  [0xf0819, "┘"],
  [0xf081a, "─"],
  [0xf081b, "│"],
  [0xf0827, "═"],
  [0xf06c, "●"],
  [0xf06d, "🔾"],
  [0xf06e, "■"],
  [0xf06f, "□"],
  [0xf070, "□"],
  [0xf071, "□"],
  [0xf072, "□"],
  [0xf073, "⬧"],
  [0xf074, "⧫"],
  [0xf075, "◆"],
  [0xf076, "❖"],
  [0xf077, "⬥"],
  [0xf080, "⓪"],
  [0xf08b, "⓿"],
  [0xf09e, "·"],
  [0xf09f, "•"],
  [0xf0a0, "·"],
  [0xf0a1, "○"],
  [0xf0a2, "○"],
  [0xf0a3, "○"],
  [0xf0a4, "◉"],
  [0xf0a5, "◎"],
  [0xf0a7, "▪"],
  [0xf0a8, "◻"],
  [0xf0aa, "✦"],
  [0xf0ab, "★"],
  [0xf0ac, "✶"],
  [0xf0ad, "✴"],
  [0xf0ae, "✹"],
  [0xf045, "☜"],
  [0xf046, "☞"],
  [0xf047, "☝"],
  [0xf048, "☟"],
  [0xf0fa, "🢭"],
  [0xf0fb, "✗"],
  [0xf0fc, "✔"],
  [0xf0fd, "☒"],
  [0xf0fe, "☑"],
  [0xf0e7, "🡸"],
  [0xf0e8, "➔"],
  [0xf0ef, "⇦"],
  [0xf0f0, "⇨"],
  [0xf0f1, "⇧"],
  [0xf0f2, "⇩"],
  [0xf022, "✂"],
  [0xf036, "⌛"],
  [0xf04a, "☺"],
  [0xf04e, "☠"],
  [0xf052, "☼"],
  [0xf054, "❄"],
  [0xf058, "✠"],
  [0xf059, "✡"],
]);

const candidate = /[\ua000-\uafff\uf020-\uf0ff\u{f0000}-\u{f09ff}]/u;
const candidates = new RegExp(candidate, "gu");
export function hasSymbols(text: string) {
  return candidate.test(text);
}
export function puaToTextSurface(text: string) {
  if (!hasSymbols(text)) return text;
  return text.replace(candidates, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    // Only explicit display substitutions enable legacy aliases.
    if (aliases.has(cp)) return symbols.get(0xf0000 | (cp & 0xfff)) ?? ch;
    if (cp >= 0xf081 && cp <= 0xf08a)
      return String.fromCodePoint(cp - 0xf081 + 0x2460);
    if (cp >= 0xf08c && cp <= 0xf095)
      return String.fromCodePoint(cp - 0xf08c + 0x2776);
    if ((cp >= 0xf02b0 && cp <= 0xf02c5) || (cp >= 0xf02ce && cp <= 0xf02e1))
      return readableNumbers(ch);
    return symbols.get(cp) ?? ch;
  });
}
export function readableNumbers(text: string) {
  return text.replace(/[\u{f02b0}-\u{f02c5}\u{f02ce}-\u{f02e1}]/gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0xf02b0) return "⓪";
    if (cp === 0xf02c5) return "⑫";
    if (cp >= 0xf02ce) return String(cp - 0xf02cd);
    return String.fromCodePoint(0x2460 + cp - 0xf02b1);
  });
}

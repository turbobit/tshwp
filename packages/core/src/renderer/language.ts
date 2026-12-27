import { layoutBaseSize } from "../model/style.js";
import { hwpUnitToPx } from "./layout/page.js";
import { textRuns } from "../model/text-runs.js";
import type { Paragraph } from "../model/section.js";
import type { CharShape, FontFace } from "../model/style.js";
// rhwp style_resolver::detect_lang_category. These are HWP slots, not Unicode scripts.
const latin =
  /[A-Za-z0-9\u00a1-\u00ac\u00ae-\u024f\u1e00-\u1eff\u2018-\u201f]/u;
const hanja = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2a6df}]/u;
const japanese =
  /[\u3040-\u30ff\u31f0-\u31ff\u3231\u3232\u3239\u32a4-\u32a8\u32d0-\u32fe\u3300-\u337f\u33cd]/u;
const symbols = [
  /[\u02b0-\u02ff\u0374\u0375\u037a-\u037e\u0384-\u038a\u038c\u038e-\u03a1\u03a3-\u03ce\u03d0-\u0482\u048a-\u04ff\u0e01-\u0e3a\u0e3f-\u0e5b]/u,
  /[\u2010-\u2017\u2020-\u2027\u2030-\u205e\u2070\u2071\u2074-\u208e\u2090-\u2094\u20a0-\u20b5\u2100-\u214e\u2153-\u2188\u2190-\u23ff\u2460-\u27ff\u2900-\u2bff]/u,
  /[\u3000-\u303f\u3200-\u321e\u3220-\u3243\u3250-\u32cf\u3380-\u33ff\ufe30-\ufe4f\uff01-\uff9f\uffa1-\uffbe\uffc2-\uffc7\uffca-\uffcf\uffd2-\uffd7\uffda-\uffdc\uffe0-\uffe6\uffe8-\uffee]/u,
];
export function detectLangCategory(ch: string) {
  const cp = ch.codePointAt(0);
  if (
    cp === undefined ||
    ch.length !== (cp > 65535 ? 2 : 1) ||
    (cp >= 0xd800 && cp <= 0xdfff)
  )
    throw new RangeError("Expected one Unicode scalar");
  if (cp === 0x318d) return 6;
  if (cp >= 0xac00 && cp <= 0xd7af) return 0;
  if (latin.test(ch)) return 1;
  if (hanja.test(ch)) return 2;
  if (japanese.test(ch)) return 3;
  for (const re of symbols) if (re.test(ch)) return 5;
  return 0;
}
/** Declared font only. Neutral punctuation and platform substitution are handled separately. */
export function declaredFont(
  faces: readonly (readonly FontFace[])[],
  shape: CharShape,
  language: number,
) {
  const id = shape.fontIds[language];
  return id === undefined ? undefined : faces[language]?.[id];
}
function asciiPunctuation(cp: number) {
  return (
    (cp >= 33 && cp <= 47) ||
    (cp >= 58 && cp <= 64) ||
    (cp >= 91 && cp <= 96) ||
    (cp >= 123 && cp <= 126)
  );
}
export function isLangNeutral(ch: string) {
  const cp = ch.codePointAt(0) ?? 0;
  return (
    asciiPunctuation(cp) ||
    cp <= 32 ||
    cp === 127 ||
    cp === 160 ||
    cp === 173 ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  );
}
export interface FontRun {
  leadingGap?: number;
  start: number;
  end: number;
  charShapeId: number;
  language: number;
}
/** Stored-run language inheritance, including neutral spaces and ideographic selectors. */
export function fontRuns(
  p: Pick<Paragraph, "text" | "charOffsets" | "charShapes">,
  latinPunctuation?: (id: number) => boolean,
  gaps?: readonly number[],
) {
  const result: FontRun[] = [];
  let carry = 0,
    scalar = 0;
  for (const run of textRuns(p)) {
    const { charShapeId } = run;
    const latin = latinPunctuation?.(charShapeId);
    let start = run.start;
    for (const ch of p.text.slice(start, run.end)) {
      const cp = ch.codePointAt(0) ?? 0;
      if (!isLangNeutral(ch)) carry = detectLangCategory(ch);
      const language = latin && asciiPunctuation(cp) ? 1 : carry;
      const end = start + ch.length;
      const last = result.at(-1);
      const gap = gaps?.[scalar++];
      if (gap)
        result.push({ start, end, charShapeId, language, leadingGap: gap });
      else if (last?.language === language && last.charShapeId === charShapeId)
        last.end = end;
      else result.push({ start, end, charShapeId, language });
      start = end;
    }
  }
  return result;
}
/** Resolve stored numeric properties independently of font availability. */
export function resolveFontMetrics(c: CharShape, language: number, dpi = 96) {
  if (!Number.isInteger(language) || language < 0 || language >= 7)
    throw new RangeError("Invalid language");
  if (!Number.isFinite(dpi) || dpi <= 0) throw new RangeError("Invalid DPI");
  const base = hwpUnitToPx(layoutBaseSize(c.baseSize), dpi);
  const fontSize = base * ((c.relativeSizes[language] ?? 100) / 100);
  return {
    fontSize,
    letterSpacing: (fontSize * (c.spacings[language] ?? 0)) / 100,
    ratio: (c.ratios[language] ?? 100) / 100,
    fontPosition: c.charOffsets[language] ?? 0,
  };
}

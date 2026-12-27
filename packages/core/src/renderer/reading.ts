import type { CharOverlap, Paragraph } from "../model/section.js";
import { fontRuns, type FontRun } from "./language.js";

// rhwp composer/pua_surface.inc.rs. Groups are stable within a decimal place.
const bases = [0xf0288, 0xf029c, 0xf02b9, 0xf02d6, 0xf0490];
function decodeDigits(text: string) {
  const groups = ["", "", ""];
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const base = bases.find(
      (b) => cp > b && cp <= b + (b === 0xf0490 ? 29 : 19),
    );
    if (!base) return undefined;
    const digit = cp - base;
    groups[Math.floor(digit / 10)] += String(digit % 10);
  }
  return groups.join("");
}
export function charOverlapPlainText(co: CharOverlap) {
  if (!co.hwpWireChars) return co.text;
  const prefix =
    "◯●□■△▲☼◇◆▢♲♺♻"[co.borderType - 1] ??
    (co.expansion === 0 ? "\u3000" : undefined);
  const text =
    co.text.startsWith("\0") || (prefix && co.text.startsWith(prefix))
      ? co.text.slice(1)
      : co.text;
  return co.borderType ? (decodeDigits(text) ?? text) : text;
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
export function overlapRuns(p: Paragraph) {
  let shape = 0;
  return (p.overlaps ?? []).map((overlap) => {
    while (
      shape + 1 < p.charShapes.length &&
      (p.charShapes[shape + 1]?.startPos ?? Infinity) <= overlap.anchorOffset
    )
      shape++;
    const charShapeId =
      overlap.charShapeIds.find((id) => id !== 0xffffffff) ??
      p.charShapes[shape]?.charShapeId ??
      0;
    return {
      text: overlap.text || "\u3000",
      language: 0,
      charShapeId,
      overlap,
    };
  });
}
// Scalar anchors refer to the original paragraph. Search ranges refer to displayed UTF-16.
export function readingProjection(p: Paragraph, gaps?: readonly number[]) {
  const source = fontRuns(p, undefined, gaps);
  if (
    !p.overlaps?.length &&
    !/[\u{f02b0}-\u{f02c5}\u{f02ce}-\u{f02e1}]/u.test(p.text)
  )
    return { text: p.text, runs: source };
  const controls = overlapRuns(p);
  let text = "",
    index = 0,
    scalar = 0;
  const runs: FontRun[] = [];
  function append(value: string, style: FontRun) {
    if (!value) return;
    const start = text.length;
    text += readableNumbers(value);
    runs.push({ ...style, start, end: text.length });
  }
  function insert() {
    while (controls[index]?.overlap.textPosition === scalar) {
      const control = controls[index++];
      if (control)
        append(charOverlapPlainText(control.overlap), {
          charShapeId: control.charShapeId,
          language: 0,
          start: 0,
          end: 0,
        });
    }
  }
  for (const run of source) {
    let begin = run.start,
      unit = begin;
    const style = () =>
      begin === run.start
        ? run
        : {
            start: begin,
            end: run.end,
            charShapeId: run.charShapeId,
            language: run.language,
          };
    for (const ch of p.text.slice(begin, run.end)) {
      if (controls[index]?.overlap.textPosition === scalar) {
        append(p.text.slice(begin, unit), style());
        begin = unit;
        insert();
      }
      scalar++;
      unit += ch.length;
    }
    append(p.text.slice(begin, run.end), style());
  }
  insert();
  return { text, runs };
}

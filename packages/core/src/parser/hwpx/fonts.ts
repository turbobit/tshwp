import type { SaxesTagNS } from "saxes";
import type { FontFace } from "../../model/style.js";
import { attr, integer } from "./header.js";
const groups = [
  "HANGUL",
  "LATIN",
  "HANJA",
  "JAPANESE",
  "OTHER",
  "SYMBOL",
  "USER",
];
const families = [
  "FCAT_MYUNGJO",
  "FCAT_GOTHIC",
  "FCAT_SSERIF",
  "FCAT_BRUSHSCRIPT",
  "FCAT_DECORATIVE",
  "FCAT_NONRECTMJ",
  "FCAT_NONRECTGT",
];
const names = new Map([
  ["굴림", "Gulim"],
  ["한컴바탕", "Haansoft Batang"],
  ["함초롬바탕", "HCR Batang"],
  ["함초롬돋움", "HCR Dotum"],
  ["신명 견명조", "Sinmyeong Gyeonmyeongjo"],
  ["신명 디나루", "Sinmyeong Dinaru"],
  ["신명 신그래픽", "Sinmyeong Singraphic"],
  ["신명 신명조", "Sinmyeong Sinmyeongjo"],
  ["신명 중고딕", "Sinmyeong JungGothic"],
  ["신명 중명조", "Sinmyeong Jungmyeongjo"],
  ["신명 태고딕", "Sinmyeong TaeGothic"],
  ["신명 태그래픽", "Sinmyeong TaeGraphic"],
  ["한양견명조", "HY GyeonMyeongJo"],
  ["한양신명조", "HY ShinMyungJo"],
  ["한양중고딕", "HY JungGothic"],
  ["명조", "Myeongjo"],
]);
function props(t: SaxesTagNS) {
  const type = attr(t, "type");
  return {
    fontType: type === "TTF" ? 1 : type === "HFT" ? 2 : 0,
    face: attr(t, "face"),
    isEmbedded: attr(t, "isEmbedded") === "1",
    binItemIdRef: attr(t, "binaryItemIDRef"),
  };
}
export class FontReader {
  readonly faces = Array.from({ length: 7 }, (): FontFace[] => []);
  private group = 0;
  private current: FontFace | undefined;
  open(t: SaxesTagNS) {
    if (t.local === "fontface" && t.attributes.lang)
      this.group = Math.max(0, groups.indexOf(attr(t, "lang")));
    if (t.local === "font") {
      const { fontType, face, ...rest } = props(t);
      this.current = {
        name: face,
        altType: fontType,
        altName: null,
        defaultName: names.get(face) ?? null,
        typeInfo: null,
        substFont: null,
        ...rest,
      };
      if (face) this.faces[this.group]?.push(this.current);
    }
    const c = this.current;
    if (!c) return;
    if (t.local === "substFont" && t.isSelfClosing) c.substFont = props(t);
    if (t.local === "typeInfo") {
      const serif =
        c.altType === 2
          ? 0
          : c.name === "굴림"
            ? 11
            : /바탕|명조/.test(c.name)
              ? 3
              : 0;
      c.typeInfo = Uint8Array.of(
        1 + families.indexOf(attr(t, "familyType")),
        serif,
        ...[
          "weight",
          "proportion",
          "contrast",
          "strokeVariation",
          "armStyle",
          "letterform",
          "midline",
          "xHeight",
        ].map((key) => integer(attr(t, key), 0, 255)),
      );
    }
  }
  close(name: string) {
    if (name === "font") this.current = undefined;
  }
}

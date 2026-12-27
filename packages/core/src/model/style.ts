export interface Style {
  localName: string;
  englishName: string;
  styleType: number;
  nextStyleId: number;
  langId: number;
  paraShapeId: number;
  charShapeId: number;
  lockForm: boolean;
  rawData?: Uint8Array;
}
const languages = (value: number) => Array.from({ length: 7 }, () => value);
export class CharShape {
  fontIds = languages(0);
  ratios = languages(100);
  spacings = languages(0);
  relativeSizes = languages(100);
  charOffsets = languages(0);
  baseSize = 0;
  bold = false;
  italic = false;
  superscript = false;
  subscript = false;
  emboss = false;
  engrave = false;
  kerning = false;
  useFontSpace = false;
  emphasisDot = 0;
  borderFillId = 0;
  textColor = 0;
  shadeColor = 0xffffffff;
  underlineColor = 0;
  underlineType: "None" | "Bottom" | "Center" | "Top" = "None";
  underlineShape = 0;
  strikethrough = false;
  strikeColor = 0;
  strikeShape = 0;
  outlineType = 0;
  shadowType = 0;
  shadowColor = 0;
  shadowOffsetX = 0;
  shadowOffsetY = 0;
  rawData?: Uint8Array;
}

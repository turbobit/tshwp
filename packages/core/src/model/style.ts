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
/** Same valid range as CharShape::layout_base_size. Keep raw values for saving. */
export function layoutBaseSize(size: number) {
  return size >= 0 && size <= 409600 ? size : 0;
}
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
export class ParaShape {
  condenseMinSpace = 0;
  autoSpaceKrEn = false;
  autoSpaceKrNum = false;
  englishBreakUnit = 0;
  koreanBreakUnit = 0;
  marginLeft = 0;
  marginRight = 0;
  indent = 0;
  spacingBefore = 0;
  spacingAfter = 0;
  lineSpacing = 0;
  lineSpacingType: "Percent" | "Fixed" | "SpaceOnly" | "Minimum" = "Percent";
  alignment: "Justify" | "Left" | "Right" | "Center" | "Distribute" | "Split" =
    "Justify";
  tabDefId = 0;
  numberingId = 0;
  borderFillId = 0;
  borderSpacing = [0, 0, 0, 0];
  headType: "None" | "Outline" | "Number" | "Bullet" = "None";
  paraLevel = 0;
  rawData?: Uint8Array;
}
export interface FontFace {
  name: string;
  altType: number;
  altName: string | null;
  defaultName: string | null;
  typeInfo: Uint8Array | null;
  isEmbedded?: boolean;
  binItemIdRef?: string;
  substFont: {
    face: string;
    fontType: number;
    isEmbedded?: boolean;
    binItemIdRef?: string;
  } | null;
}
export interface TabItem {
  position: number;
  hwpxCasePositionChar: boolean;
  tabType: number;
  fillType: number;
}
export class TabDef {
  attr = 0;
  autoTabLeft = false;
  autoTabRight = false;
  tabs: TabItem[] = [];
  rawData?: Uint8Array;
}

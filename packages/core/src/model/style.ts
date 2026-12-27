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

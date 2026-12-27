export interface CopySource {
  file: File;
  paragraphs: string[];
}
export interface SaveRequest {
  text: string;
  image: Uint8Array;
  source?: CopySource;
}
export type Action =
  | { type: "open"; file: File }
  | { type: "edit" }
  | { type: "move"; delta: number }
  | { type: "search"; term: string };
import type { CharShape, ParaShape } from "@tshwp/core";
export type TextStyle = Pick<
  CharShape,
  | "baseSize"
  | "bold"
  | "italic"
  | "textColor"
  | "shadeColor"
  | "underlineType"
  | "strikethrough"
> & { families: string[]; spacing: number; fontSize: number; baseline: number };
export interface CellLocation {
  parent: number;
  table: number;
  rows: number;
  cols: number;
  cell: number;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  header: boolean;
}
export type Row = {
  location: CellLocation | undefined;
  text: string;
  section: number;
  alignment: ParaShape["alignment"] | undefined;
  runs: {
    leadingGap: number | undefined;
    start: number;
    end: number;
    style: TextStyle | undefined;
  }[];
};
export type Result =
  | { type: "edit"; paragraphs: string[] | null }
  | { type: "error"; message: string }
  | {
      type: "content";
      rows: Row[];
      start: number;
      total: number;
      format: string;
      sectionCount: number;
      match: { row: number; offset: number; length: number } | null;
      notice: string;
    };

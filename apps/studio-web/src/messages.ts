export type Action =
  | { type: "open"; file: File }
  | { type: "move"; delta: number }
  | { type: "search"; term: string };
export type Row = { text: string; section: number };
export type Result =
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

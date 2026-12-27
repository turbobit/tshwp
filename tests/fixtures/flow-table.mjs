import { zipSync, unzipSync, strToU8 } from "fflate";
import { textPagesFixture } from "./text-pages.mjs";
export function flowTableFixture(rowCount = 3, block = false) {
  const files = unzipSync(textPagesFixture());
  const para = (text) =>
    '<p paraPrIDRef="0"><run charPrIDRef="0"><t>' + text + "</t></run></p>";
  const cell = (row, col, span, across, alignment, text) =>
    `<tc header="${Number(row === 0)}"><subList vertAlign="${alignment}">${para(text)}</subList><cellAddr colAddr="${col}" rowAddr="${row}"/><cellSpan rowSpan="${span}" colSpan="${across}"/><cellSz width="${12000 * across}" height="${3000 * span}"/></tc>`;
  const rows = Array.from(
    { length: rowCount },
    (_, r) =>
      "<tr>" +
      (r === 0
        ? cell(0, 0, 1, 2, "CENTER", "제목")
        : (r === 1
            ? cell(r, 0, 2, 1, "BOTTOM", "왼쪽")
            : r === 2
              ? ""
              : cell(r, 0, 1, 1, "TOP", "가")) +
          cell(r, 1, 1, 1, "TOP", "행 " + r)) +
      "</tr>",
  );
  const table = `<tbl ${block ? 'textWrap="TOP_AND_BOTTOM" ' : ""}rowCnt="${rowCount}" colCnt="2" cellSpacing="0" pageBreak="CELL" repeatHeader="1"><sz width="24000" height="${3000 * rowCount}" widthRelTo="ABSOLUTE" heightRelTo="ABSOLUTE"/><pos treatAsChar="${Number(!block)}" flowWithText="1" vertRelTo="PARA" horzRelTo="PARA"/><outMargin left="0" right="0" top="0" bottom="0"/><inMargin left="300" right="300" top="150" bottom="150"/>${rows.join("")}</tbl>`;
  files["Contents/section0.xml"] = strToU8(
    "<sec>" +
      para("앞") +
      '<p paraPrIDRef="0"><run charPrIDRef="0">' +
      table +
      "</run></p>" +
      para("뒤") +
      "</sec>",
  );
  return zipSync(files, { mtime: new Date(2020, 0, 1) });
}

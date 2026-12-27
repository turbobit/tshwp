import { zipSync, unzipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "./empty-cell.mjs";
export function inlineTableFixture() {
  const table =
    '<tbl rowCnt="1" colCnt="1"><sz width="2500" height="6000"/><pos treatAsChar="1"/><tr><tc><subList><p><run><t>셀</t></run></p></subList></tc></tr></tbl>';
  function row(content, starts) {
    return `<p><run>${content}</run><linesegarray>${starts.map((pos, i) => `<lineseg textpos="${pos}" vertpos="${i * 6000}" vertsize="6000" textheight="1000" baseline="800" horzsize="9000"/>`).join("")}</linesegarray></p>`;
  }
  const section =
    "<sec>" +
    [
      row("<t>제목<lineBreak/></t>" + table, [0]),
      row("<t>앞쪽제목<lineBreak/></t>" + table, [0, 2]),
      row("<t>첫째<lineBreak/>  </t>" + table, [0, 3]),
      row("<t>💡<lineBreak/>다음<lineBreak/></t>" + table, [0, 3, 6]),
      row(table + "<t><lineBreak/> </t>", [0, 9]),
      row("<t>한글<lineBreak/>본문<lineBreak/></t>" + table, [0]),
      row("<t>앞</t>" + table + "<t>뒤</t>", [0]),
    ].join("") +
    "</sec>";
  return zipSync(
    {
      ...unzipSync(emptyCellFixture()),
      "Contents/section0.xml": strToU8(section),
    },
    { mtime: new Date(2020, 0, 1), level: 0 },
  );
}

import { zipSync, unzipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "./empty-cell.mjs";
export function textPagesFixture() {
  const rows = ["한글 A1", "둘째 줄", "새 쪽", "마지막 줄"];
  const section = rows
    .map(
      (text, i) =>
        `<p paraPrIDRef="0" pageBreak="${Number(i === 2)}"><run charPrIDRef="0"><t>${text}</t></run><linesegarray><lineseg textpos="0" vertpos="${(i % 2) * 1800}" vertsize="1200" textheight="1200" baseline="960" spacing="600" horzpos="0" horzsize="42520" flags="393216"/></linesegarray></p>`,
    )
    .join("");
  return zipSync(
    {
      ...unzipSync(emptyCellFixture()),
      "Contents/header.xml": strToU8(
        '<head secCnt="1"><fontface lang="HANGUL"><font id="0" face="Noto Sans KR" type="TTF"/></fontface><fontface lang="LATIN"><font id="0" face="Noto Sans KR" type="TTF"/></fontface><charPr id="0" height="1200" textColor="#123456"><fontRef hangul="0" latin="0"/></charPr><paraPr id="0"><align horizontal="LEFT"/></paraPr></head>',
      ),
      "Contents/section0.xml": strToU8("<sec>" + section + "</sec>"),
    },
    { mtime: new Date(2020, 0, 1), level: 0 },
  );
}

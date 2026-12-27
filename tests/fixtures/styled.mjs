import { zipSync, unzipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "./empty-cell.mjs";
export function styledFixture(selfClosing = false) {
  const compose = selfClosing
    ? '<compose composeText="한&amp;글"/>'
    : '<compose circleType="CHAR" charSz="0" composeType="SPREAD" charPrCnt="1" composeText="한&amp;글"><charPr prIDRef="0"/></compose>';
  return zipSync(
    {
      ...unzipSync(emptyCellFixture()),
      "Contents/header.xml": strToU8(
        '<head><fontface lang="HANGUL"><font face="한글 글꼴" type="TTF"/></fontface><fontface lang="LATIN"><font face="Roman Test" type="TTF"/></fontface><charPr id="0" height="1200" textColor="#123456"><spacing latin="5"/><bold/></charPr><charPr id="1" height="1500"><italic/></charPr><charPr id="2" height="1200"><supscript/><offset latin="10"/></charPr><charPr id="3" height="1200"><subscript/><relSz latin="75"/></charPr><paraPr id="0"><align horizontal="CENTER"/><autoSpacing eAsianEng="1" eAsianNum="1"/></paraPr></head>',
      ),
      "Contents/section0.xml": strToU8(
        '<sec><p paraPrIDRef="0"><run charPrIDRef="0"><t>가💡AB</t></run><run charPrIDRef="1"><t>CD끝</t></run></p><p><run><t>기본 정렬</t></run></p><p paraPrIDRef="0"><run charPrIDRef="0"><t>📚가AB1나</t></run></p><p><run><t>💡</t>' +
          compose +
          '<t>끝</t></run></p><p><run charPrIDRef="2"><t>X</t></run><run charPrIDRef="3"><t>Y</t></run></p></sec>',
      ),
    },
    { mtime: new Date(2020, 0, 1), level: 0 },
  );
}

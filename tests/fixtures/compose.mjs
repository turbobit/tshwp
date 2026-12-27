import { zipSync, unzipSync, strToU8 } from "fflate";
import { emptyCellFixture } from "./empty-cell.mjs";

export function composeFixture(version, form) {
  const ns =
    version === "2011"
      ? "http://www.hancom.co.kr/hwpml/2011"
      : "http://www.owpml.org/owpml/2024";
  const endings = {
    empty: "/>",
    paired: "></hp:compose>",
    child: '><hp:charPr prIDRef="0"/></hp:compose>',
  };
  const compose = `<hp:compose circleType="CHAR" charSz="0" composeType="SPREAD" charPrCnt="${form === "child" ? 1 : 0}" composeText="한&amp;글"${endings[form]}`;
  const zip = unzipSync(emptyCellFixture());
  zip["Contents/section0.xml"] = strToU8(
    `<hs:sec xmlns:hs="${ns}/section" xmlns:hp="${ns}/paragraph"><hp:p><hp:run charPrIDRef="0"><hp:t>💡</hp:t>${compose}<hp:t>끝</hp:t></hp:run></hp:p></hs:sec>`,
  );
  return zipSync(zip, { mtime: new Date(2020, 0, 1), level: 0 });
}

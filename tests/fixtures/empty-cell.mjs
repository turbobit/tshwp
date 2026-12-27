import { zipSync, strToU8 } from "fflate";
export function emptyCellFixture() {
  return zipSync(
    {
      mimetype: strToU8("application/hwp+zip"),
      "Contents/content.hpf": strToU8(
        '<opf:package xmlns:opf="http://www.idpf.org/2007/opf/"><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="no"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>',
      ),
      "Contents/header.xml": strToU8(
        '<head secCnt="1"><paraPr id="0"><align horizontal="CENTER"/></paraPr></head>',
      ),
      "Contents/section0.xml": strToU8(
        '<sec><p paraPrIDRef="0"><run><t>제목</t></run></p><p><run><tbl rowCnt="1" colCnt="1"><tr><tc><subList/></tc></tr></tbl></run></p></sec>',
      ),
    },
    { mtime: new Date(2020, 0, 1), level: 0 },
  );
}

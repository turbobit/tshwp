import { zipSync, strToU8 } from "fflate/browser";
const ns = "http://www.hancom.co.kr/hwpml/2011/";
const meta = "http://www.hancom.co.kr/hwpml/2016/meta/pkg#";
const languages = [
  "HANGUL",
  "LATIN",
  "HANJA",
  "JAPANESE",
  "OTHER",
  "SYMBOL",
  "USER",
];
const fontRefs = languages.map((l) => l.toLowerCase() + '="0"').join(" ");
const faces = languages
  .map(
    (l) =>
      `<hh:fontface lang="${l}" fontCnt="1"><hh:font id="0" face="Noto Sans KR" type="TTF" isEmbedded="0"/></hh:fontface>`,
  )
  .join("");
const header = `<hh:head xmlns:hh="${ns}head" xmlns:hc="${ns}core" version="1.5" secCnt="1">
<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
<hh:refList>
<hh:fontfaces itemCnt="7">${faces}</hh:fontfaces>
<hh:charProperties itemCnt="1"><hh:charPr id="0" height="1200" textColor="#000000" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="0"><hh:fontRef ${fontRefs}/></hh:charPr></hh:charProperties>
<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>
<hh:paraProperties itemCnt="1"><hh:paraPr id="0" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0"><hh:align horizontal="LEFT" vertical="BASELINE"/><hh:lineSpacing type="PERCENT" value="160" unit="HWPUNIT"/></hh:paraPr></hh:paraProperties>
<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>
</hh:refList></hh:head>`;
const setup = `<hp:secPr id="0" textDirection="HORIZONTAL" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" spaceColumns="1134"><hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY"><hp:margin header="4252" footer="4252" gutter="0" left="8504" right="8504" top="5669" bottom="4252"/></hp:pagePr></hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>`;
const opf = `<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:title/><opf:language>ko</opf:language><opf:meta name="creator" content="text">tshwp</opf:meta></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header"/><opf:itemref idref="section0"/></opf:spine></opf:package>`;
const container =
  '<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/><ocf:rootfile full-path="META-INF/container.rdf" media-type="application/rdf+xml"/></ocf:rootfiles></ocf:container>';
const rdf = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:pkg="${meta}"><rdf:Description rdf:about=""><rdf:type rdf:resource="${meta}Document"/><pkg:hasPart rdf:resource="Contents/header.xml"/><pkg:hasPart rdf:resource="Contents/section0.xml"/></rdf:Description><rdf:Description rdf:about="Contents/header.xml"><rdf:type rdf:resource="${meta}HeaderFile"/></rdf:Description><rdf:Description rdf:about="Contents/section0.xml"><rdf:type rdf:resource="${meta}SectionFile"/></rdf:Description></rdf:RDF>`;
function xml(body: string) {
  return strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body,
  );
}
export function content(text: string, prefix = "hp:") {
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code < 32 && code !== 9 && code !== 10) ||
      (code >= 0xd800 && code <= 0xdfff) ||
      code === 0xfffe ||
      code === 0xffff
    )
      throw new RangeError("Invalid HWPX paragraph character");
  }
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\t", "<" + prefix + 'tab width="0" leader="0" type="1"/>')
    .replaceAll("\n", "<" + prefix + "lineBreak/>");
}
export function checkPreview(previewPng: Uint8Array) {
  if (
    previewPng.length < 45 ||
    ![137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82].every(
      (n, i) => previewPng[i] === n,
    ) ||
    ![0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130].every(
      (n, i) => previewPng[previewPng.length - 12 + i] === n,
    )
  )
    throw new RangeError("Expected a PNG preview");
}
/** Creates a new single-section file. Each string is one paragraph; LF is a soft break. */
export function createTextHwpx(
  paragraphs: readonly string[],
  previewPng: Uint8Array,
): Uint8Array {
  checkPreview(previewPng);
  const rows = paragraphs.length ? paragraphs : [""];
  const body = rows
    .map(
      (text, i) =>
        `<hp:p id="${i}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">${i === 0 ? setup : ""}<hp:t>${content(text)}</hp:t></hp:run></hp:p>`,
    )
    .join("");
  return zipSync(
    {
      mimetype: [strToU8("application/hwp+zip"), { level: 0 }],
      "version.xml": [
        xml(
          `<hv:HCFVersion xmlns:hv="${ns}version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.5" application="tshwp" appVersion="0.0.0"/>`,
        ),
        { level: 0 },
      ],
      "Contents/header.xml": xml(header),
      "Contents/section0.xml": xml(
        `<hs:sec xmlns:hs="${ns}section" xmlns:hp="${ns}paragraph" xmlns:hc="${ns}core">${body}</hs:sec>`,
      ),
      "Preview/PrvImage.png": previewPng,
      "Preview/PrvText.txt": strToU8(rows.join("\r\n")),
      "settings.xml": xml(
        `<ha:HWPApplicationSetting xmlns:ha="${ns}app"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="16"/></ha:HWPApplicationSetting>`,
      ),
      "Contents/content.hpf": xml(opf),
      "META-INF/container.xml": xml(container),
      "META-INF/container.rdf": xml(rdf),
      "META-INF/manifest.xml": xml(
        '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>',
      ),
    },
    { mtime: new Date(2020, 0, 1) },
  );
}

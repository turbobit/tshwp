# @tshwp/core

[rhwp](https://github.com/edwardkim/rhwp)를 순수 TypeScript로 이식 중인 [tshwp](https://github.com/turbobit/tshwp)의 ESM 문서 엔진입니다. Rust, WASM 또는 원본 저장소 없이 사용할 수 있습니다. 현재 알파 버전이며 공개 API는 변경될 수 있습니다.

```sh
npm install @tshwp/core@alpha
```

Node.js 22에서 ESM으로 설치 검증했습니다. 텍스트 조회에는 글꼴이 필요하지 않습니다.

```ts
import { HwpDocument, readFontMetrics } from "@tshwp/core";

export function firstParagraph(bytes: Uint8Array): string {
  const doc = new HwpDocument(bytes);
  try {
    if (!doc.getSectionCount() || !doc.getParagraphCount(0)) return "";
    return doc.getTextRange(0, 0, 0, doc.getParagraphLength(0, 0));
  } finally {
    doc.free();
  }
}

export function firstTextPage(
  bytes: Uint8Array,
  family: string,
  ttf: Uint8Array,
) {
  const metrics = readFontMetrics(ttf);
  const doc = new HwpDocument(bytes, {
    layout: "stored",
    faces: () => [{ family, metrics }],
  });
  try {
    return { count: doc.pageCount(), svg: doc.renderPageSvg(0) };
  } finally {
    doc.free();
  }
}
```

HWP 5와 HWPX의 본문 조회 예제입니다. 표 셀 등 하위 문단은 `readDocumentText`와 `paragraphsInOrder`로 순회할 수 있습니다. 보호 문서나 지원하지 않는 형식은 오류가 발생합니다.

`HwpDocument`는 읽기 API 일부를 지원합니다. 원본의 전체 페이지 렌더링, 기존 파일 편집과 원본 형식 보존 저장은 지원하지 않습니다. 두 번째 예제는 저장된 줄 위치가 있는 단일 단 본문용입니다. 글꼴은 호출자가 제공하며 SVG 표시 환경에도 같은 글꼴이 필요합니다. `layout: "reflow"`는 일반 본문을 다시 조판합니다. 두 모드의 쪽 수와 SVG는 텍스트 기준이며 그림·도형·테두리를 재현하지 않습니다. 글꼴 옵션이 없거나 해당 구조를 처리할 수 없으면 렌더링은 오류를 반환할 수 있습니다.

MIT 라이선스와 원본 저작권 고지는 LICENSE에 포함됩니다.

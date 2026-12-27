# @tshwp/core

[rhwp](https://github.com/edwardkim/rhwp)를 순수 TypeScript로 이식 중인 [tshwp](https://github.com/turbobit/tshwp)의 ESM 문서 엔진입니다. Rust, WASM 또는 원본 저장소 없이 사용할 수 있습니다. 현재 개발용 패키지이며 공개 API는 변경될 수 있습니다.

```ts
import { HwpDocument } from "@tshwp/core";

export function firstParagraph(bytes: Uint8Array): string {
  const doc = new HwpDocument(bytes);
  try {
    if (!doc.getSectionCount() || !doc.getParagraphCount(0)) return "";
    return doc.getTextRange(0, 0, 0, doc.getParagraphLength(0, 0));
  } finally {
    doc.free();
  }
}
```

HWP 5와 HWPX의 본문 조회 예제입니다. 표 셀 등 하위 문단은 `readDocumentText`와 `paragraphsInOrder`로 순회할 수 있습니다. 보호 문서나 지원하지 않는 형식은 오류가 발생합니다.

`HwpDocument`는 읽기 API 일부를 지원합니다. 원본의 전체 페이지 렌더링, 기존 파일 편집과 원본 형식 보존 저장은 지원하지 않습니다. 별도 조판 함수는 글꼴 데이터와 지원되는 문단 구조가 필요합니다.

MIT 라이선스와 원본 저작권 고지는 LICENSE에 포함됩니다.

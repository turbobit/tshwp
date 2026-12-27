# tshwp

[Edward Kim과 기여자의 rhwp](https://github.com/edwardkim/rhwp/tree/devel)를 순수 TypeScript로 이식하는 독립 MIT 프로젝트다. 현재 웹 앱은 HWP 5와 HWPX의 텍스트를 기기 안에서 열어 읽는다. 원본 페이지 조판과 편집은 개발 중이다.

## 실행

Node 22.23 이상과 pnpm 12.18.0에서 다음 명령을 사용한다.

```sh
pnpm install --frozen-lockfile
pnpm dev:web
```

파일을 선택하거나 창에 끌어 놓는다. Ctrl 또는 ⌘와 O로 열고 F로 검색한다. 표시 구간은 문단 단위이며 원본 쪽 번호와 무관하다. 다른 문서를 읽다가 실패하면 기존 본문을 유지한다.

## 코어

[npm의 @tshwp/core](https://www.npmjs.com/package/@tshwp/core)는 알파 버전이다. 첫 버전은 다음 명령으로 설치한다.

```sh
npm install @tshwp/core@0.1.0-alpha.1
```

```ts
import { readDocumentText, paragraphsInOrder } from "@tshwp/core";

const doc = readDocumentText(bytes);
for (const section of doc.sections) {
  for (const paragraph of paragraphsInOrder(section)) {
    console.log(paragraph.text);
  }
}
```

`readingProjection(paragraph)`로 겹침 문자와 한컴 기호를 포함한 읽기용 텍스트와 서식 구간을 얻는다. 구간의 시작과 끝은 표시 문자열의 UTF-16 단위다. `paragraph.text`와 원문 위치는 바뀌지 않는다.

원본과 같은 이름의 읽기 API는 최상위 문단을 대상으로 한다. 위치와 길이는 유니코드 스칼라 단위다.

```ts
import { HwpDocument } from "@tshwp/core";

const doc = new HwpDocument(bytes);
try {
  for (let i = 0; i < doc.getSectionCount(); i++) {
    for (let j = 0; j < doc.getParagraphCount(i); j++) {
      const length = doc.getParagraphLength(i, j);
      console.log(doc.getTextRange(i, j, 0, length));
    }
  }
} finally {
  doc.free();
}
```

[조회 API와 제한 사항](docs/porting/api-compatibility.md)을 확인한다.

제품 빌드와 검사에는 Rust 및 원본이 필요 없다. `pnpm verify`로 확인한다. 웹 빌드는 apps/studio-web/dist에 생성된다. 브라우저 검사는 `pnpm exec playwright install chromium` 후 `pnpm test:e2e`로 실행한다.

추가로 Rust와 비교하려면 `pnpm init:reference` 후 `pnpm verify:full`을 사용한다. [개발 환경](docs/architecture/development.md) · [검증](docs/verification/strategy.md) · [이식 상태](docs/porting/status.md) · [한계](docs/known-issues.md) · [다음 작업](docs/next-steps.md)

웹 시작 화면에서 **새 문서 작성**을 열고 Enter로 문단을 나누세요. Ctrl+S 또는 ⌘S로 본문을 확인한 새 HWPX를 다운로드합니다. 초안은 현재 탭 메모리에만 남습니다. 웹과 Windows Electron에서 단일 구역 HWPX를 연 뒤 **사본 편집**으로 문단 수를 유지하며 문단별로 한 텍스트 요소 안에서 수정할 수 있습니다. 여러 서식이 섞인 문단에서 변경 위치가 모호하면 저장을 중단합니다. 다른 파일명으로 저장하세요. 개체와 서식 편집, 원본 덮어쓰기는 지원하지 않습니다.

Windows에서 공유 UI를 쓰는 Electron 실험판을 실행하려면 [데스크톱 준비 절차](docs/architecture/electron.md)를 참고하세요. 명령은 `pnpm dev:desktop`, `pnpm test:electron`입니다.

## npm 패키지 검증

`@tshwp/core`는 공개 알파 배포용 패키지다. 루트와 앱은 비공개로 유지한다. `pnpm test:package`는 npm으로 코어 tarball을 만들고 작업 공간 밖의 임시 프로젝트에 설치한다. 설치된 패키지의 파일 목록, 라이선스, 타입 선언과 [사용 예제](packages/core/README.md)를 확인한 뒤 HWPX 첫 문단을 읽는다. 의존성 설치에 npm 레지스트리 접근이 필요할 수 있다. 이 명령은 게시하지 않는다.

`pnpm pack:core`는 소비자 검증에 통과한 동일 파일을 `artifacts/npm/`에 저장한다. 게시 전에는 npm 스코프 쓰기 권한과 인증, 버전, 지원 API 목록과 대상 환경 검증 결과를 확인한다.

게시 후 해당 버전의 소스에서 `pnpm test:published`를 실행하면 임시 npm 캐시로 공개 레지스트리의 동일 버전을 설치한다. 로컬 패키지와 SHA-512 무결성 값이 일치하는지 확인하고 README의 TypeScript 예제를 실행한다. 게시 직후에는 npm 검사로 다운로드가 지연될 수 있다.

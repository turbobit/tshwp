# 저장 줄 기반 본문 페이지 검증

고정 기준 edwardkim/rhwp devel 69efa5927189d0601b3902212e0664fe220eaad8의 renderer/svg.rs, canvas_text_font.rs, web_canvas.rs를 확인했다. 관련 원본은 #2771, #5756이다. 별도 tshwp 이슈는 없다.

## 구현 범위

기존 읽기 화면에서는 문단별로 브라우저가 줄을 나눴다. 코어의 layoutStoredTextPages는 단일 단의 저장 줄을 용지 본문 좌표로 옮긴다. 명시적 쪽 나눔과 세로 위치가 되감기는 경계를 사용한다. renderTextPageSvg와 paintTextPageCanvas는 같은 문자 위치를 사용한다. Canvas 호출자는 바탕색과 픽셀 배율을 선택하고 현재 경로를 마무리한 뒤 호출한다.

이 경로는 본문 텍스트 확인용이다. 복합 문단과 저장 줄이 없는 문단은 실패한다. 일반 재조판, 양쪽 정렬 분배, 내장 글꼴 선택, 개체·배경·문단 꾸밈, 머리말·꼬리말은 미완성이다. 기존 읽기 화면과 HwpDocument API에는 자동 적용하지 않았다.

## 재현

Windows Node 22에서 pnpm init:reference 후 pnpm test:pages를 실행한다. 합성 HWPX는 tests/fixtures/text-pages.mjs에서 만든다. 고정 원본의 NotoSansKR-Regular.ttf를 검증에만 사용한다. 2쪽 4줄, 공백 제외 13자의 글자, 색, 크기, 좌표, 영숫자의 textLength와 lengthAdjust를 비교했다. 최대 위치 오차는 2.85e-14px 미만이다. 픽셀 비교와 별개로 좌표의 부동소수점 오차만 1e-9px까지 허용한다.

Playwright 설치 후 TEST_BROWSER를 chromium, firefox, webkit 중 하나로 지정하고 pnpm test:visual을 실행한다. artifacts/text-pages 아래에 원본과 TS SVG, 쪽별 보고서, 엔진별 PNG, 차이와 겹침 이미지를 기록한다. 권리 확인이 필요한 글꼴 원본은 배포하거나 CI에 올리지 않는다.

- SVG는 원본과 같은 본문 클립과 영문·숫자 폭 보정 적용 후 세 브라우저에서 두 쪽 모두 다른 픽셀이 0개다.
- 원본 SVG를 직접 표시한 화면과 TS Canvas를 비교한다. 흰 바탕 1배율에서 모든 RGB 채널이 일치해야 한다. 픽셀 마스크나 허용 오차는 쓰지 않는다.
- 추가로 원본 SVG의 좌표와 textLength를 읽어 별도 Canvas에 재생한다. 이 경로만 원본 요소에서 자연 폭을 읽는다. 제품 경로는 TS 모델과 Canvas measureText를 사용한다. 원본 WASM Canvas 엔진은 실행하지 않는다.

## 교차 비교 수정 결과

Windows에서 2d1d456의 그리기 코드와 비교 도구로 기존 실패를 재현하고 동일한 2쪽의 모델·글꼴·원본 SVG로 다시 측정했다. 숫자는 쪽별 RGB 불일치 픽셀 수다.

| 브라우저              | 수정 전 1쪽 | 수정 전 2쪽 | 수정 후 1쪽 | 수정 후 2쪽 |
| --------------------- | ----------: | ----------: | ----------: | ----------: |
| Chromium 161.0.8219.4 |         757 |         696 |           0 |           0 |
| Firefox 162.0.1       |           6 |           0 |           0 |           0 |
| WebKit 27.2           |           1 |           0 |           0 |           0 |

Canvas는 영숫자 등의 SVG textLength를 반영하지 않아 같은 글꼴과 좌표에서도 글자 폭에 차이가 났다. 두 출력이 공통으로 계산하는 길이에 맞춰 Canvas의 가로 배율을 조정한다. 영문 A의 전진폭만 바꿀 때 잉크 폭이 바뀌고 한글 글리프의 잉크 폭은 그대로인지 별도 검사한다.

Chromium에서는 투명 캔버스와 흰 종이의 글자 안티앨리어싱 차이, 소수점 용지 크기의 화면 배율도 영향을 줬다. apps/studio-web/src/text-canvas.ts의 prepareTextCanvas는 동일 크기의 빈 SVG로 브라우저의 뷰포트 변환만 읽는다. Blink 계열은 사용자 에이전트로 구분하고 불투명 캔버스와 1/64 CSS px 폭 단위를 사용한다. 폰트가 준비된 뒤 다음과 같이 호출한다.

```ts
const { canvas, ctx, metrics } = prepareTextCanvas(page);
paintTextPageCanvas(page, ctx, metrics);
```

다른 호스트에서 Canvas를 직접 생성하는 경우 배경, 픽셀 배율과 글꼴 측정 조건을 맞춰야 한다. measureText가 없는 사용자 정의 출력은 종전 장평만 적용한다. 다른 배율, 브라우저 식별값을 변경한 환경, macOS와 Linux는 미검증이다.

전체 검증과 원격 Actions 통과로 간주하지 않는다. 다음 작업은 실제 문서와 원본 Canvas 실행 비교, 줄 재생성, 개체 배치다.

## 재현 정보와 판정

합성 HWPX의 SHA-256은 00886e61a1c1f16bd24a93610bdd01f501943a17e03058e206c2baf882d5ce1b, Noto Sans KR의 SHA-256은 6e06a7fe5d696ca719894a23f36bb2b1be8c816a5937cd4ad0f23ca67780dd74였다. summary.json에서 새 실행의 해시를 확인한다. 브라우저별 environment.json, results.json에 실행 버전과 차이가 있는 픽셀의 최소·최대 좌표를 담는다. 좌표는 0부터 시작하며 양 끝을 포함한다.

흰색이 아닌 픽셀을 셀 때 빨강 채널만 검사해 빨강 성분이 255인 색을 누락했다. RGB 세 채널을 모두 검사하도록 수정한 결과 Chromium 원본 SVG의 본문 픽셀은 1쪽 802개, 2쪽 708개였다. 전체 RGB 불일치 수는 바뀌지 않았다.

수동 render-diff.yml은 세 엔진을 모두 실행하고 하나라도 실패하면 작업을 실패로 판정한다. 요약과 이미지·입력·측정 JSON을 남기며 글꼴 바이너리는 업로드 대상에서 제외한다. 현재 비교 입력은 아래와 같다. 원격 실행은 미검증이다.

## 편집과 자동 페이지 나눔

기준 69efa592, pnpm test:pages 및 Windows에서 TEST_BROWSER를 chromium, firefox, webkit으로 각각 지정한 pnpm test:visual로 확인했다. 기본 저장 줄 2쪽, 편집기로 문두에 텍스트를 추가한 2쪽, 저장 줄 없는 100문단의 자동 분할 3쪽이다. 편집 후에는 동일한 본문으로 저장 줄을 제거한 HWPX를 Rust에서 열어 비교했다. 최대 글자 좌표 차이는 6.83e-13px 미만이었다. 1배율에서 SVG·Canvas·좌표 재생 63개 비교 모두 RGB 차이 0픽셀이다. 입력과 폰트 해시는 각각 artifacts/text-pages 아래 summary.json, reflow/summary.json, pagination/summary.json에 기록한다. 각 브라우저 results.json의 source와 localPage로 원본 쪽을 찾는다. 공개 복합 문서나 WASM Canvas는 검증 대상에 포함되지 않는다.

## Studio의 HWPX 저장 미리보기

작성 중 150ms 뒤 로컬 글꼴로 그린 첫 쪽 축소 이미지를 표시하고 저장 시 같은 본문이면 같은 캔버스를 쓴다. 760px 미만 뷰포트는 본문과 미리보기를 전환한다. 실제 프린트 페이지 재현과는 구분한다. E2E는 편집 전후 변경 및 다운로드 PNG 동일성을 검사한다. Windows Electron에서는 취소 후 재저장까지 확인했다. pnpm test:roundtrip은 100만 자 이상의 단일 문단에서 첫 쪽 이미지가 유지되는지도 확인한다.

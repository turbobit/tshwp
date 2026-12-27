# 저장 줄 기반 본문 페이지 검증

고정 기준 edwardkim/rhwp devel 69efa5927189d0601b3902212e0664fe220eaad8의 renderer/svg.rs, canvas_text_font.rs, web_canvas.rs를 확인했다. 관련 원본은 #2771, #5756이다. 별도 tshwp 이슈는 없다.

## 구현 범위

기존 읽기 화면에서는 문단별로 브라우저가 줄을 나눴다. 코어의 layoutStoredTextPages는 단일 단의 저장 줄을 용지 본문 좌표로 옮긴다. 명시적 쪽 나눔과 세로 위치가 되감기는 경계를 사용한다. renderTextPageSvg와 paintTextPageCanvas는 같은 문자 위치를 사용한다. Canvas 호출자는 바탕색과 픽셀 배율을 선택하고 현재 경로를 마무리한 뒤 호출한다.

이 경로는 본문 텍스트 확인용이다. 복합 문단과 저장 줄이 없는 문단은 실패한다. 일반 재조판, 양쪽 정렬 분배, 내장 글꼴 선택, 개체·배경·문단 꾸밈, 머리말·꼬리말은 미완성이다. 기존 읽기 화면과 HwpDocument API에는 자동 적용하지 않았다.

## 재현

Windows Node 22에서 pnpm init:reference 후 pnpm test:pages를 실행한다. 합성 HWPX는 tests/fixtures/text-pages.mjs에서 만든다. 고정 원본의 NotoSansKR-Regular.ttf를 검증에만 사용한다. 2쪽 4줄, 공백 제외 13자의 글자, 색, 크기, 좌표, 영숫자의 textLength와 lengthAdjust를 비교했다. 최대 위치 오차는 2.85e-14px 미만이다. 픽셀 비교와 별개로 좌표의 부동소수점 오차만 1e-9px까지 허용한다.

Playwright 설치 후 TEST_BROWSER를 chromium, firefox, webkit 중 하나로 지정하고 pnpm test:visual을 실행한다. artifacts/text-pages 아래에 원본과 TS SVG, 쪽별 보고서, 엔진별 PNG, 차이와 겹침 이미지를 기록한다. 권리 확인이 필요한 글꼴 원본은 배포하거나 CI에 올리지 않는다.

- SVG는 원본과 같은 본문 클립과 영문·숫자 폭 보정 적용 후 세 브라우저에서 두 쪽 모두 다른 픽셀이 0개다.
- 원본 SVG 좌표를 Canvas fillText로 다시 그린 경우에도 TS Canvas와 모두 일치했다. 이 비교는 원본 WASM Canvas 엔진을 실행하지 않는다.
- 원본 SVG와 TS Canvas를 직접 비교하면 1·2쪽 차이가 Chromium 757·696, Firefox 6·0, WebKit 1·0 픽셀이다. 1배율, 흰 바탕, RGB 완전 일치 기준이다. 동일 문자라도 백엔드가 다르면 렌더링 차이가 있다. 이 교차 비교 때문에 pnpm test:visual은 실패한다. 원본 실루엣 점수로 환산하지 않는다.

전체 검증과 원격 Actions 통과로 간주하지 않는다. 다음 작업은 실제 문서와 원본 Canvas 실행 비교, 줄 재생성, 개체 배치다.

# 저장 줄의 글자 모양, 탭과 혼용 문단 간격 이식

기준은 edwardkim/rhwp devel 69efa5927189d0601b3902212e0664fe220eaad8이다. 연결된 tshwp 원격 이슈는 없다. 원본의 #7190, #6300, #8160, #7170에 대응하는 자료와 현재 구현을 확인했다.

## 변경과 재현

- 기존 줄 비교에서는 합친 텍스트가 같으면 내부 글자 모양과 언어 차이를 찾지 못했다. src/renderer/composer/stored_lines_runs.inc.rs와 model/paragraph.rs에 맞춰 packages/core/src/renderer/layout/lines.ts에서 문단별 저장 축을 선택하고 줄 내부 구간을 보존한다. 저장 문자열과 원시 줄 시작 위치는 바꾸지 않는다.
- parser/doc_info.rs와 parser/hwpx/header.rs에 대응해 문단 줄바꿈 단위와 탭 정의를 읽는다. 본문 탭의 미지정 폭과 0폭을 구별한다. 연속 탭과 목차 쪽 번호에 대한 채움선 위치를 계산한다.
- renderer/layout/text_measurement.rs 및 conjoining_jamo.rs의 좌표 규칙을 measurement.ts, positions.ts, jamo.ts로 이식했다. 실제 글꼴을 선택하고 측정하는 기능은 호출자가 제공한다.
- apps/studio-web의 Worker가 한글·영문·숫자 자동 간격을 문단별로 구한다. 검색 강조 시 한 간격을 두 번 적용하지 않는다. tests/e2e.mjs의 서식 입력에서 확대 전후 간격을 확인한다.
- 추가 모델 필드는 저장 줄 구간, 표 배치, 문단의 탭과 줄바꿈 속성이다. 직접 Table 객체를 만드는 코드는 새 필드를 확인해야 한다.

## 검증

Windows Node 22.23.4에서 pnpm init:reference 후 pnpm verify:full로 재현한다. 로컬 브라우저 동작은 pnpm test:e2e, 반복 비용은 pnpm benchmark:lines로 확인한다. 서브모듈을 변경하지 않고 scripts/verification/native/build.rs에서 고정 소스의 필요한 함수만 검증용으로 컴파일한다.

문서 구조 38개, 저장 줄 조합 48개 입력의 7,758문단·10,190줄·22,947구간, 유니코드 스칼라 1,112,064개, 측정 규칙 5,432건을 대조했다. 줄 비교가 추가로 읽는 원본 문서 9개와 합성 파일 1개는 전체 문서 구조 비교 집계에 포함하지 않는다. 38개를 미리 읽고 100회 줄 조합한 Windows 단일 실행은 1,070.49ms, 최대 RSS 105,124 KiB였다. 글꼴 실측·페이지 렌더링 시간은 제외했다.

## 남은 검증

원본 실제 글꼴 프로그램, 그림과 표가 함께 있는 줄, 캡션, 글꼴에 따른 줄바꿈과 페이지 분할, 전체 페이지의 SVG 및 Canvas 비교가 남았다. 브라우저 읽기 화면의 CSS 간격은 쪽 조판 증적에서 제외한다. 시각 회귀 검증과 원격 Actions가 끝난 PR로 표시하지 않는다.
겹침 문자는 원문 API와 읽기용 문자열을 분리했다. test:lines에서 원본 char_overlap_plain_text와 pua_to_text_surface를 비교하고 브라우저에서 이모지와 겹침 문자 양쪽을 함께 검색한다. CSS 읽기 화면의 네모 숫자 표시는 검색용 문자이며 쪽 그림과의 일치는 미검증이다.
기준 69efa5927189d0601b3902212e0664fe220eaad8. Windows Node 22.23.4 pnpm verify:full 통과. pnpm test:lines 실행 후 브라우저 검사를 실행하면 #8441의 HWP 제목 2개를 실제 파일에서 찾는다. 기준 기호 표의 단일 문자 대조는 pnpm test:lines에 포함된다. 사용자 문서는 업로드하지 않는다.
resolveFontMetrics는 언어별 상대 크기를 먼저 비율로 만든다. 단위 테스트는 음수 자간과 영 크기, 비정상 슬롯을 다루며 test:lines는 원본 resolve_styles 결과의 일곱 언어 값 모두를 확인한다.
웹 읽기 화면은 HWP 5와 HWPX 일반 본문의 Hangul2024 규칙을 적용한다. 상대 크기 75%인 아래첨자는 본문 16px에서 7.68px, 기준선 아래 1.44px다. Windows WebKit에서 em과 %는 9px로 나타났고 px에서 원래 크기를 확인했다. test:e2e는 기본 크기와 110% 확대를 검사한다. 원본 #5756 HWP는 보호 문서라 입력 검증에서 제외했다.
issue6029 및 docs1269 HWPX 표본 두 개와 tests/fixtures/styled.mjs를 공통 검증에 추가했다. test:lines로 파일을 준비한 뒤 브라우저에서 두 실제 입력의 첨자 CSS 크기 및 기준선 이동을 확인한다. 빈 compose 추가 입력의 원본 차이는 docs/known-issues.md에 재현 명령과 함께 기록했다.
pnpm test:lines는 검증 전용 build.rs에서 원본 style_params와 두 공백 함수 및 effective_font_size를 추출한다. Rust 경로와 접근 범위를 어댑터에 맞추고 동일한 입력으로 1,536가지 조합의 글자·공백 크기, 장평, 탭 폭을 비교한다.

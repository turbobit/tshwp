# 재개 순서

1. AGENTS.md와 Git 상태, 최근 커밋, docs/upstream.json, docs/porting/status.md를 읽고 pnpm check:upstream, pnpm verify:full, pnpm test:e2e로 현재 상태를 확인한다. 기준 SHA는 검토 없이 옮기지 않는다.
2. 저장 줄의 텍스트·글자 모양·언어는 pnpm test:lines로 검증한다. 제어 전용 문단의 논리 개체, 그림과 표가 함께 있는 줄, 캡션도 별도 검증한다. composeTextLines는 초기 줄 조합이다. 현재 브라우저 읽기 화면은 자체 줄바꿈을 사용한다.
3. resolveFontMetrics, measurementParams와 scriptDrawMetrics를 사용해 renderer/style_resolver.rs의 글꼴 결정과 renderer/layout/text_measurement.rs의 폭 측정, composer/line_breaking.rs의 실제 줄바꿈을 이식한다. computeCharPositions의 측정 콜백과 실제 글꼴을 연결한다. 지금까지 문자 좌표 비교는 원본의 개별 글자·자모 조합 측정값을 입력했다. 같은 글꼴에서 음수 자간·장평·탭·금칙 처리와 혼용 문단을 대조한다.
4. renderer/typeset.rs의 단 이동과 쪽 분할, 표 행 분할·각주·그림 배치를 검증한다. PageRenderTree, SVG·Canvas, 실제 쪽 이미지 비교를 순서대로 연결한다. 현재 용지·단 영역 비교를 쪽 수 검증으로 집계하지 않는다.
5. macOS와 Linux 실기기 검증, 장기 메모리 측정, 편집·저장 및 Electron은 별도 체크포인트로 유지한다. 원본의 확정된 코드와 직접 관련된 최신 변경을 우선한다.

6. pnpm test:fonts, pnpm test:pages와 pnpm test:visual로 정적 글꼴과 단일 단 본문 출력을 확인한다. docs/pr/text-pages.md의 1배율 일치를 유지하면서 배율별·실제 문서 비교를 확장한다. 현재 저장 줄 경로에는 원본 전체 페이지 API를 연결하지 않는다.
7. pnpm test:edits와 pnpm test:roundtrip으로 문단 편집과 새 파일 생성을 확인한다. 원본 형식 보존 저장, 앵커와 이력을 갖춘 편집 UI 연결이 남았다. pnpm test:electron은 Windows에서 검증했다. 다른 OS의 실행 결과와 닫기·복구, 파일 연결을 별도로 점검한다.

8. wrapOverflowToken과 layoutOverflowWord는 긴 낱말 분할에 한정한다. composer/line_breaking.rs의 폭 판정은 fitTextToken으로 대조했다. fillTextLines는 일반 낱말, 연속 공백과 강제 개행을 처리한다. layoutStaticParagraph는 제어가 없는 단일 구간에서 글꼴 폭과 줄 경계를 연결했다. 한글 자동 간격을 반영했다. 자간 보정, 탭과 강제 개행 뒤의 좌표, 세로 배치를 연결한다. 저장 줄이 없는 문단에서 기존 고정 길이 분할을 일반 재조판으로 간주하지 않는다.

- pnpm test:flow로 기본 스타일 줄 배치, pnpm test:fonts로 실제 글꼴 폭 기반 줄 배치를 검증한다.

- 생성 입력 비교는 docs/known-issues.md 참조. 69efa592의 비공개 줄 채우기 함수에서 반복 상태 3건을 관측했다. 실제 문서에 대한 영향은 미확인이다. 원본 결함으로 확인하기 전 임의로 호환 코드를 넣지 않는다.

- layoutReflowedTextPages는 저장 줄을 덮어쓰지 않고 편집 스냅샷을 재배치한다. 자연 폭 단일 단의 첫 검증이며 복합 개체·기본 라틴 문자 외의 커닝·탭·필드가 있는 줄 정렬과 웹 및 데스크톱 편집기 UI 연결이 남았다.

- layoutTableGrid는 단독 인라인 표 텍스트 재조판에 연결했다. HWPX 단독 문단 기준 위아래 배치 표에 paginateTableRows와 placeTableCells를 연결했다. 행 병합·반복 머리행·위 정렬 일반 행의 빈 하단 축소를 검증했다. 다음은 셀 내부 글줄 분할, 추가 앵커와 테두리·배경이다. 겹치는 저장 열 제약, 그림·캡션·중첩 표는 미검증이다.

- 새 문서 미리보기는 HWPX에 포함되는 PNG다. 일반 문서의 인쇄 페이지 화면과 구분한다. 웹과 Electron 작업 중 E2E가 사용하는 dist를 다시 빌드하지 않도록 검증을 순서대로 실행한다. 저장된 문서를 불러와 원래 형식과 개체를 보존한 채 편집·저장하는 기능은 미완료다.

- docs/upstream/issues.md의 turbobit 작성 11건은 별도 세션의 원본 PR 반영 대기. 관련 혼합 개체와 편집 이슈의 우선순위는 보류한다. 일반 본문 조판 및 패키지 소비자 검증을 독립적으로 진행한다.

- 로컬 코어의 replaceHwpxParagraphs는 기존 HWPX의 문단마다 변경 위치를 확정할 수 있는 텍스트 요소 하나를 교체하고 저장 직후 재검사한다. before와 after, 0 기반 section과 paragraph, 기존 PNG가 있으면 새 PNG를 전달한다. 서명·여러 서식에 걸친 교체·기존 HWP 저장은 지원하지 않는다. 공유 Studio의 사본 저장은 단일 구역 본문에 한정한다. 가로 단일 단 생성 문서의 재조판과 저장 줄 정렬 3종을 검증했다. 다음은 복합 서식과 개체의 조판·저장이다.

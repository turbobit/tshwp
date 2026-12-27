# HWP 및 HWPX 텍스트 보기

기준 69efa5927189d0601b3902212e0664fe220eaad8. src/parser의 cfb_reader, body_text, hwpx를 core로 옮기고 rhwp-studio/src/core/wasm-bridge.ts의 문서 교체 순서를 참고했다. 관련 원본 #2070과 #8939. 연결된 tshwp 이슈 없음.

이전에는 Node에서 스트림을 개별로 읽었다. 이제 pnpm dev:web에서 문서를 열고 검색한다. 신규 readDocumentText API는 원본 HwpDocument 일부를 대신하는 텍스트 전용 진입점이다.

pnpm verify와 pnpm test:text 및 pnpm test:e2e를 사용했다. Windows Node 22에서 23개 원본 문서의 최상위 문단 117개를 비교했다. 입력은 tests/golden의 해시로 식별한다. 브라우저별 합성 문서는 201문단이며 화면에는 최대 80문단이 표시된다. 별도 Worker에서 열어 실패한 교체가 기존 문서를 지우지 않는지 검사한다.

검증 범위와 남은 차이는 docs/known-issues.md 및 docs/verification/benchmarks.md 참조. 레이아웃과 페이지 시각 검증, macOS와 Linux 실기기 및 GitHub Actions 실행은 미확인이다.

## 병합 셀 구조 검증

기준 SHA 69efa5927189d0601b3902212e0664fe220eaad8의 src/parser/control.rs, hwpx/section.rs와 src/model/table.rs를 비교했다. 기존 평탄화된 문단을 유지하면서 Paragraph.tables로 셀 소속을 추적한다. TableGrid.cellAt(row, col)은 0부터 시작한다. Windows에서 pnpm verify:full로 HWP 19개와 HWPX 8개의 표 85개, 셀 1,217개 및 격자 1,505칸을 대조했다. 원본의 큰 표와 다른 조회 정책은 docs/known-issues.md에 기록했다. 현재 웹 화면은 읽기 구간 안에서 HTML 표를 표시한다. 원본의 물리적 배치는 미구현이다.

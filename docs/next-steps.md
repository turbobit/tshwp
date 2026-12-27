# 재개 순서

1. AGENTS.md와 Git 상태, 최근 커밋, docs/upstream.json, docs/porting/status.md를 읽고 pnpm check:upstream, pnpm verify:full, pnpm test:e2e로 현재 상태를 확인한다. 기준 SHA는 검토 없이 옮기지 않는다.
2. renderer/composer/stored_lines_runs.inc.rs와 model/paragraph.rs의 HWPX 줄 축 보정(#5961·#7190), 인라인 표 개행, 개체 뒤의 텍스트, 캡션을 추가 입력으로 검증한다. composeTextLines는 초기 줄 조합이다. 현재 브라우저 읽기 화면은 자체 줄바꿈을 사용한다.
3. renderer/style_resolver.rs의 글꼴 결정과 renderer/layout/text_measurement.rs의 폭 측정, composer/line_breaking.rs의 실제 줄바꿈을 이식한다. 동일 글꼴에서 음수 자간·장평·탭·금칙 처리와 스크립트 혼합을 대조한다.
4. renderer/typeset.rs의 단 이동과 쪽 분할, 표 행 분할·각주·그림 배치를 검증한다. PageRenderTree, SVG·Canvas, 실제 쪽 이미지 비교를 순서대로 연결한다. 현재 용지·단 영역 비교를 쪽 수 검증으로 집계하지 않는다.
5. macOS와 Linux 실기기 검증, 장기 메모리 측정, 편집·저장 및 Electron은 별도 체크포인트로 유지한다. 원본의 확정된 코드와 직접 관련된 최신 변경을 우선한다.

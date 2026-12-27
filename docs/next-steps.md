# 재개 순서

1. AGENTS.md와 작업 트리, 최근 커밋과 서브모듈 상태를 확인한다. pnpm check:upstream, pnpm verify:full 및 pnpm test:e2e로 대조한다. 확정한 devel과 현재 변경을 중심으로 검토한다.
2. src/model/table.rs의 병합 셀 조회와 불규칙 행을 이식한다. 셀 여백·테두리와 글자·문단 모양 정의를 비교한다. 저장된 줄과 실제 조판 결과를 구분한다.
3. 섹션 용지·여백, 글꼴 측정, 줄 배치, 페이지 분할을 검증한 뒤 SVG·Canvas와 전체 페이지 비교를 진행한다. 웹은 현재 텍스트 읽기 전용이다.
4. Windows 외 macOS·Linux에서도 설치와 비교, 브라우저 시험을 확인한다. 편집·저장 및 Electron은 공통 코어를 이용한다.

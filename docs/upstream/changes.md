# 기준 이력

2026-12-27 KST 최초 조회. [Fork main과 devel 비교](https://github.com/edwardkim/rhwp/compare/915ddb6e8aebd2ff147a14e280b38646f4939141...69efa5927189d0601b3902212e0664fe220eaad8)에서 devel에만 996개, Fork에만 3개 커밋. Fork devel 없음. 기준 자동 승격 금지. 전체 검증 전 lastVerifiedCommit은 null로 둔다.
변경별 detected → analyzed → applicable 또는 not-applicable → porting → implemented → verified 순으로 증적을 기록한다.

2026-12-27 13:08 KST detected. [기준 이후 변경 13건](https://github.com/edwardkim/rhwp/compare/69efa5927189d0601b3902212e0664fe220eaad8...5b180ce8d7772227a3bf285ff3c542149c748371). src/document_core/queries/rendering.rs, src/renderer/equation/hancom_glyphs.rs, src/renderer/svg.rs 변경을 확인했다. 수식과 SVG 비교 시 출력 영향 검토가 필요하다. 줄 채우기 소스는 목록에 없었다. 원본 변경은 미반영이며 기준과 검증 SHA를 유지한다.

5b180ce8 분석 결과. 13개 커밋은 [#7688](https://github.com/edwardkim/rhwp/issues/7688)의 수식 인쇄 글꼴을 다루는 [병합 PR #10936](https://github.com/edwardkim/rhwp/pull/10936)으로 모인다. 비교 API의 커밋 설명과 변경 파일 기준으로 수식 전용 문자의 내장 글꼴 범위, 인용부호 대체, 중복 글꼴 순서, 본문과 수식 CSS용 글꼴 이름, Canvas2D 인쇄 중 글꼴 연결과 복원이 대상이다. 향후 수식·인쇄 이식에 적용한다. 같은 문서의 화면·SVG·인쇄 출력에서 인용부호와 미분 기호를 구별하고 인쇄 뒤 다음 문서의 글꼴 선택이 바뀌지 않는지 대조한다. 현재 정적 본문 폭 비교에는 이 수식 경로가 없다. 동작 미검증.

2026-12-27 14:17 KST에 원본 devel 5b180ce8 및 개인 포크 turbobit/rhwp main 915ddb6e를 다시 확인했다. 양쪽 모두 이전 조회와 동일하다. line_breaking.rs의 Git 객체는 기준과 같았다. 원본 전체 동등성을 확인하지 않았으므로 baselineCommit과 lastVerifiedCommit은 유지했다.

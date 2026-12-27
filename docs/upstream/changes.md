# 기준 이력

2026-12-27 KST 최초 조회. [Fork main과 devel 비교](https://github.com/edwardkim/rhwp/compare/915ddb6e8aebd2ff147a14e280b38646f4939141...69efa5927189d0601b3902212e0664fe220eaad8)에서 devel에만 996개, Fork에만 3개 커밋. Fork devel 없음. 기준 자동 승격 금지. 전체 검증 전 lastVerifiedCommit은 null로 둔다.
변경별 detected → analyzed → applicable 또는 not-applicable → porting → implemented → verified 순으로 증적을 기록한다.

2026-12-27 13:08 KST detected. [기준 이후 변경 13건](https://github.com/edwardkim/rhwp/compare/69efa5927189d0601b3902212e0664fe220eaad8...5b180ce8d7772227a3bf285ff3c542149c748371). src/document_core/queries/rendering.rs, src/renderer/equation/hancom_glyphs.rs, src/renderer/svg.rs 변경을 확인했다. 수식과 SVG 비교 시 출력 영향 검토가 필요하다. 줄 채우기 소스는 목록에 없었다. 원본 변경은 미반영이며 기준과 검증 SHA를 유지한다.

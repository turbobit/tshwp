# 이슈 관찰 (2026-12-27, 표본)

- [#1932 인코딩 부분 손상](https://github.com/edwardkim/rhwp/issues/1932) 종료. DocInfo의 단독 surrogate로 전체 로드 거부. #1942 → #1962 f60e90e5f1b50f6d574766732d36b22b01e3f0bd. ByteReader에서 U+FFFD 치환을 시험하고 HWPX header.xml UTF-8은 별도 검증한다.
- [#9248 ViewText 유실](https://github.com/edwardkim/rhwp/issues/9248) 종료. 비배포 문서의 보조 스트림 보존을 저장 회귀 대상으로 둔다. 수정 SHA와 TS 검증 미확인.
- [#5585 쪽수 불일치](https://github.com/edwardkim/rhwp/issues/5585) 진행 중. 한컴 출력과 별도 쪽수 비교 필요. [#10917](https://github.com/edwardkim/rhwp/issues/10917) 삽입 후 삭제와 재열기 시 쪽수 차이. 두 건 모두 원인 및 TS 영향 미검증.
- 원본은 bug, layout, hwp5, hwpx, regression 등을 함께 사용한다. 열린 마일스톤에 v1.0.0, v2.0.0과 iOS 단계가 있으며 Discussions 활성화. 조회 당시 최신 GitHub Release v0.9.3.

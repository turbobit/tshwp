# 이슈 관찰 (2026-12-27, 표본)

- [#1932 인코딩 부분 손상](https://github.com/edwardkim/rhwp/issues/1932) 종료. DocInfo의 단독 surrogate로 전체 로드 거부. #1942 → #1962 f60e90e5f1b50f6d574766732d36b22b01e3f0bd. ByteReader에서 U+FFFD 치환을 시험하고 HWPX header.xml UTF-8은 별도 검증한다.
- [#9248 ViewText 유실](https://github.com/edwardkim/rhwp/issues/9248) 종료. 비배포 문서의 보조 스트림 보존을 저장 회귀 대상으로 둔다. 수정 SHA와 TS 검증 미확인.
- [#5585 쪽수 불일치](https://github.com/edwardkim/rhwp/issues/5585) 진행 중. 한컴 출력과 별도 쪽수 비교 필요. [#10917](https://github.com/edwardkim/rhwp/issues/10917) 삽입 후 삭제와 재열기 시 쪽수 차이. 두 건 모두 원인 및 TS 영향 미검증.
- 원본은 bug, layout, hwp5, hwpx, regression 등을 함께 사용한다. 열린 마일스톤에 v1.0.0, v2.0.0과 iOS 단계가 있으며 Discussions 활성화. 조회 당시 최신 GitHub Release v0.9.3.

## 2026-12-27 turbobit 작성 이슈

GitHub Issues에서 작성자로 조회하여 PR을 제외했다. 55건 중 열린 11건을 아래에 정리했다. 앞의 여섯 건은 재조판 및 표 배치, 이후 다섯 건은 개체 편집 및 저장 검증 대상이다. TS에서 같은 문제가 재현됐다는 뜻은 아니다. 별도 rhwp PR이 devel에 반영되면 해당 변경 SHA와 기준판 출력을 구분해 비교한다.

- [#10917](https://github.com/edwardkim/rhwp/issues/10917) 한 글자 삽입·삭제 후 쪽 경계와 좌표 복원
- [#10908](https://github.com/edwardkim/rhwp/issues/10908) 표 삽입 시 8단위 제어 위치와 뒤쪽 서식·개체 순서 보존
- [#10910](https://github.com/edwardkim/rhwp/issues/10910) 인라인 표와 그림·각주·책갈피가 섞인 줄의 높이와 다음 문단 간격
- [#10911](https://github.com/edwardkim/rhwp/issues/10911) 여러 인라인 표 중 하나가 전폭일 때 앞뒤 텍스트 보존
- [#10916](https://github.com/edwardkim/rhwp/issues/10916) 자리차지 표와 인라인 표 혼합 시 첫 줄 표시
- [#10940](https://github.com/edwardkim/rhwp/issues/10940) 어울림 표와 인라인 표 혼합 시 본문 회피와 다음 문단 위치
- [#10909](https://github.com/edwardkim/rhwp/issues/10909) 그림·책갈피 삽입 후 수식과 도형의 중복·누락 검사
- [#10918](https://github.com/edwardkim/rhwp/issues/10918) 도형 묶기와 풀기 후 같은 문단 서식 및 저장 후 줄 높이
- [#10919](https://github.com/edwardkim/rhwp/issues/10919) 표 추가·삭제 즉시 뒤 캡션 번호 갱신
- [#10925](https://github.com/edwardkim/rhwp/issues/10925) 수식과 떠 있는 도형이 있는 HWPX 재열기 후 다음 문단 위치
- [#10939](https://github.com/edwardkim/rhwp/issues/10939) 변경 추적 편집 문서를 HWP로 저장한 뒤 한글 2024에서 열기

### #10917 검증 범위

기준 69efa59271의 samples에서 issue8715, issue7840, issue6132의 신고 HWP를 읽었다. 첫 섹션에 각각 15, 57, 120문단이 있고 신고 위치(0부터 1, 8, 119번 문단)는 모두 ParagraphRangeEditor가 연결 개체 때문에 거부했다. 실제 세 문서에서 편집 후 쪽 수와 재열기는 미검증이다.

pnpm test:pages는 별도 100문단 HWPX에서 1번 문단, 다음 각 쪽 첫 문단과 마지막 문단의 위치 1에 가를 넣고 직접 삭제한다. 매번 편집 중 배치가 변하고 삭제 후 Rust 최초 출력과 비교한 3쪽의 전체 TS 배치가 복원되는지 확인한다. Rust 편집기 동작과 저장 결과의 비교는 남아 있다.

## 대기 상태

위 11건은 사용자 요청으로 별도 세션의 원본 PR을 기다린다. 여기서는 중복 제출하거나 수정 동작을 선반영하지 않는다. 직접 관련 없는 일반 본문 배치, 파싱, 뷰어, 패키지 검증을 계속한다. 내부 줄 배치 반복은 docs/known-issues.md, 빈 겹침 요소는 docs/verification/compose.md의 별도 관찰이며 공개 결함으로 확정하지 않았다.

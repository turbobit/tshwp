# 현재 워크플로 분석

고정 트리에서 읽은 26개 워크플로의 이벤트와 job 목록은 docs/porting/inventory.json, 조건·needs·권한·캐시 및 아티팩트 설정은 pnpm check:api로 재생성되는 artifacts/inventory.json의 workflows에 있다.

- ci.yml은 push, PR 및 수동 실행으로 preflight, nextest 아카이브 구성·재사용, lint, native와 frontend 검증 등 24개 job을 정의한다. PR 동시 실행 취소와 신뢰된 캐시 생성을 구별한다.
- render-diff는 PR 및 수동 실행에서 현재 base 병합 트리와 신뢰된 영향 분류기를 검사한 뒤 비교한다. full-renderer-sweep는 수동 실행으로 환경을 선택하며 캐시와 결과 아티팩트를 쓴다.
- fuzz-smoke, layout-anomaly-advisory는 일정 및 수동 실행, proptest-roundtrip은 PR 및 수동 실행이다. pr-ci-summary는 workflow_run을 받는다.
- tshwp는 현재 읽기 권한과 PR 취소, pnpm 캐시, 제품 및 비교 분리를 적용한다. 쓰기 권한이 필요한 pull_request_target, 이슈 자동 종료, 배포와 게시 작업은 이식하지 않는다. 렌더러 및 저장 모듈이 생길 때 해당 검증을 추가한다.

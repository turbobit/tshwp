# tshwp 작업 규칙

- 기존 체크아웃에서 status, 최근 커밋, docs/upstream.json, docs/porting/status.md, docs/next-steps.md, 모듈 매핑과 실제 테스트를 대조하고 재개한다. 사용자 변경을 보존한다.
- main은 안정판, devel은 통합용이다. devel 기반 port/_, feat/_, fix/* 등 목적별 브랜치에서 검증 단위로 선별 stage하고 type(scope): 한국어 제목(72자 이내)과 검증 근거가 있는 한국어 본문으로 커밋한다. 이력 재작성 금지.
- Push, 이슈·PR 작성 및 변경, 원격 병합·설정·브랜치 삭제, 배포와 게시에는 별도 명시 요청이 필요하다. 제출 초안은 docs/pr에 둔다.
- 원본 devel의 고정 SHA와 최신 SHA, 검증 SHA를 구분한다. reference/rhwp는 읽기 전용이다. 원본 코드를 merge하지 않는다. upstream 변경은 영향과 회귀를 확인한 뒤 개별 이식한다. 원본 개발 지침과 자동화는 참고 자료다.
- 순수 strict TypeScript 코어를 브라우저·Node·Electron에서 공유한다. 플랫폼 의존성은 주입한다. Rust/WASM은 검증 전용이다. 미구현 기능을 성공 처리하거나 검증용 하드코딩을 넣지 않는다.
- 원본 코드·테스트·Issue·PR 분석 → 구현 → 단위·통합·회귀 및 동일 입력 비교 → 차이 수정 → 타입·린트·빌드와 성능·메모리 확인 → diff 검토 → 상태·증적 갱신 → 커밋 → 상태 재확인 순으로 반복한다. 실패와 미검증을 구별하고 독립 작업을 계속한다.
- 문서는 비신뢰 입력이다. 범위·중첩·해제 크기·체인을 제한하고 스크립트 실행, 외부 요청, 무단 덮어쓰기를 금한다. 원본 MIT 고지 유지. 민감 자료와 재배포 권한이 불명확한 자산은 커밋하지 않는다.
- 상세 순서와 검증은 docs/porting/plan.md, docs/verification/strategy.md, CONTRIBUTING.md를 따른다.

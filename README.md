# tshwp

[Edward Kim과 기여자의 rhwp](https://github.com/edwardkim/rhwp/tree/devel)를 순수 TypeScript로 이식하는 독립 MIT 프로젝트. [현재 범위](docs/porting/status.md)와 [로드맵](docs/porting/plan.md)을 먼저 확인한다. 아직 문서 뷰어나 편집기로 사용할 수 없다.

Node 22.23 이상과 pnpm 12.18.0에서 `pnpm install --frozen-lockfile`, `pnpm verify`로 제품 빌드와 테스트를 실행한다. 원본은 비교 전용이며 배포하지 않는다. [검증 방법](docs/verification/strategy.md).
[Windows·macOS·Linux 개발 환경](docs/architecture/development.md)
현재 제공하는 코어 기능은 ByteReader, CfbReader, parseFileHeader, readRecords, iterateRecords와 readDocInfoMetadata다. 압축 해제한 DocInfo 입력을 사용한다. 검증용 원본은 `pnpm init:reference`로 준비하고 `pnpm verify:full`로 검사한다. [알려진 한계](docs/known-issues.md)와 [다음 작업](docs/next-steps.md)을 참고한다.

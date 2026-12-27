# HWP5 입력과 비교 기반

대상 devel. 기준 69efa5927189d0601b3902212e0664fe220eaad8. 관련 원본 #1932, #6208, #9030, #9051. 연결된 tshwp 이슈 없음.

기존 빈 저장소에서 src/parser의 byte_reader, header, record, cfb_reader, doc_info 일부를 packages/core/src로 이식했다. pnpm install --frozen-lockfile → pnpm init:reference → pnpm verify:full로 재현한다. Windows Node 22.23.4, Rust 1.94.0. 17개 원본 템플릿과 입력 해시는 tests/golden/streams.json 참조.

TS 단위 17건, 비교 254건, 템플릿 17개에서 스트림 51개, 레코드 2,851개, 글꼴 387개 일치. 100만 개 초과 시 기존 제한을 없애고 순차 처리도 제공한다. 측정 조건은 docs/verification/benchmarks.md 참조.

독립적인 HwpDocument 공개 API와 전체 문서 파싱은 아직 제공하지 않는다. 미실행 플랫폼과 차이는 docs/known-issues.md 참조. 원격 CI 미실행.

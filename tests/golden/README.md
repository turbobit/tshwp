# HWP 스트림 기준

출처는 reference/rhwp/template의 추적된 HWP 17개다. 문서별 재배포 권한은 미확인으로 입력 파일은 포함하지 않는다. streams.json에 고정 SHA, 입력 해시 및 Rust 결과의 정규 JSON SHA-256과 건수를 기록한다. 사용자 파일은 비교 대상으로 자동 수집하지 않는다.

pnpm test:documents는 Rust CfbReader와 TypeScript의 FileHeader, DocInfo, BodyText/Section0 원본 바이트와 두 레코드 스트림의 태그, 레벨, 크기, 페이로드를 비교한다. 코어에서 DEFLATE와 zlib을 해제한다. 기준 변경 시에만 node scripts/verification/documents.mjs --write로 재생성하고 차이를 검토한다.
metadataSha256은 문서 속성 10개, 인쇄 방식과 언어별 글꼴의 이름·유형·대체 정보·기본 이름 배열에 대한 Rust 기준 결과다. faces는 언어 그룹 전체 레코드 수다.
hwpx.json은 추가 HWP·HWPX 원본 15개와 자체 MIT 합성 입력 1개의 SHA-256이다. pnpm test:text는 고정 트리의 샘플만 git show로 artifacts/hwpx에 추출하고 tests/fixtures/empty-cell.mjs로 빈 셀 입력을 생성한다. 원본 파일은 재배포하지 않는다. Rust parse_document의 문단과 셀 내부 문자 및 저장 줄, 스타일, 표, 용지와 단 영역을 비교하고 DocumentCore로 읽기 API를 대조한다. pnpm benchmark:open은 같은 입력을 다시 해시로 확인한다.

# 체크포인트

- Phase 0 최초 구성. 이전 커밋 없음. 기존 빈 C:/dev/tshwp에서 독립 이력 시작. 원격 조회 불가로 origin URL만 지정. 기준은 docs/upstream.json. 원본 LICENSE와 SHA를 직접 조회했다. 원본 다운로드와 빌드 검증 진행 중.
- Phase 0–2, 이전 8e37c82. pnpm strict ESM, src/parser/byte_reader.rs → packages/core/src/binary/byte-reader.ts. #1932/#1962. 고정 SHA에서 별도 다운로드한 소스로 Rust 단위 14개, TS 단위 4개와 비교 106건 통과. 끝을 넘긴 seek 후 read_exact 실패 시 커서 차이를 수정했다. pnpm verify 통과. 서브모듈 대조는 설치 후 재실행.
- Phase 1 운영, 이전 020c25b. 원본 CONTRIBUTING과 통합 PR 관행을 참고해 9개 양식과 PR 기준, 기본 CI와 비교 CI를 분리했다. 양식 로컬 검사와 라벨 출력만 실행. 원격 적용 및 Actions 미실행.
- Phase 3–4 단일 스트림, 이전 ebd3e36. src/parser/header.rs → packages/core/src/parser/hwp/header.ts. 버전 지원 판정과 파싱 분리, 플래그와 EncryptVersion 보존. Rust 24개, TS 5개, 동일 입력 누적 140개 통과(고정 SHA 다운로드). #9248 저장 보존은 미검증.
- Phase 4 레코드, 이전 494e9ce. src/parser/record.rs → packages/core/src/parser/hwp/record.ts. #9030/#9051 예약 태그 꼬리, 확장 크기 초과와 정상 페이로드를 대조했다. pnpm verify TS 8개, 고정 SHA 원본 모듈 테스트 36개 및 누적 비교 252개 통과. 태그명과 표시 형식 미이식. 기본 한도 100만 개는 원본과 다른 보호 조치이며 실문서 검토 필요.
- Phase 4 대량 레코드, 이전 a542b9e. 사용자 지시에 따라 개수 한도를 제거했다. readRecords와 iterateRecords 모두 1,000,001건 처리. 예약 태그는 오프셋으로 보류 후 필요할 때 재독한다. TS 10개, Rust 36개, 누적 254건 비교 통과. 위의 100만 한도 기록은 과거 상태다.
- Phase 1 기여 정책, 이전 9a49099. 원본 CONTRIBUTING, SECURITY와 사용자 지시를 반영했다. 현재 확인된 커서 차이와 레코드 개수 제한은 TS 문제라 원본 제출 대상이 아니다.
- Phase 0 플랫폼, 이전 70a9032. 세 OS 및 Node 22/24 기본 CI 조합을 설정했다. Windows 로컬 검증만 실행했고 원격 매트릭스는 미실행.
- Phase 0 기준 확정, 이전 e6e36b2. reference/rhwp gitlink와 devel 69efa5927189d0601b3902212e0664fe220eaad8을 대조했다. Windows 로컬 sparse checkout으로 과거 PR 첨부 자료를 작업 경로에서 제외했다. Git 객체 누락 0, 원본 변경 없음, LICENSE 동일. 서브모듈로 Rust 36건 및 비교 254건 재통과.
- Phase 1 인벤토리, 이전 a9dfa14. 고정 Git 트리와 최신 devel 일치. pnpm check:api, check:upstream, porting:status와 lint 통과. 워크플로 26개, wasm_bindgen 후보 739건. 포팅 맵 7개는 검토 중인 부분집합이다. 전체 기능 검증률 미측정.
- Phase 2 CFB, 이전 2be547a. src/parser/cfb_reader.rs → packages/core/src/cfb/reader.ts. FAT·DIFAT·MiniFAT·디렉터리 경로 및 순환 감지. 원본 crate 빌드에 필요한 saved/blank2010.hwp를 참조 목록에 추가했다. 원본 HWP 템플릿 17개에서 51개 스트림과 2,851개 레코드 일치. 손상 체인과 512/4096바이트 섹터 단위 검사 통과. 전체 본문·페이지 검증은 미실시.
- Phase 3–4 DocInfo 일부, 이전 c4b5c53. src/parser/doc_info.rs → packages/core/src/parser/hwp/doc-info.ts. 282바이트 속성, ID 매핑, 언어별 대체 글꼴, 인쇄 키(#6208) 처리. Windows pnpm verify:full 통과. TS 17건과 비교 254건, 실입력 17개에서 속성 10개 필드, 인쇄 방식, 글꼴 레코드 총 387개 대조. 기존 스트림 해시와 건수 불변. 합성 282바이트 사례는 TS 단위 검증만 수행.
- Phase 1·4 재개 준비, 이전 111d8c0. pnpm init:reference는 기존 참조 SHA와 상태 검증 통과. 새 장비 최초 복제·macOS·Linux·원격 CI는 미검증. Windows에서 frozen 설치, verify:full, Rust 모듈 테스트 36건, 양식 검사와 YAML 구문 검사 통과. 2026-12-27 09:11 KST 원본 devel 재조회 결과 기준과 일치. 전체 이식 검증 전이라 lastVerifiedCommit은 null이다. 다음은 docs/next-steps.md의 압축 스트림 처리다.
- Phase 2 압축, 이전 11dc677. src/parser/cfb_reader.rs → binary/inflate.ts. Node zlib 검증 어댑터를 fflate 브라우저 모듈로 교체했다. 큰 zlib 입력의 첫 stored 블록 오인식을 LEN/NLEN 대조로 수정했다. 원본 17개 템플릿과 기존 해시, 정상·손상·압축 출력 경계 및 백만 바이트 시험을 대조했다.
- Phase 4 본문, 이전 6d71bc3. src/parser/body_text.rs → parser/hwp/body-text.ts, open.ts, model/section.ts. #2070 빈 줄 정규화와 #8939 줄 플래그를 적용했다. Rust parse_document와 17개 파일 32개 최상위 문단의 텍스트·위치 256개, 글자 모양 참조와 저장 줄 35개를 대조했다. 필드 연결과 객체 의미, 중첩 본문 비교는 미완료다.
- Phase 5 HWPX 텍스트, 이전 0286c9a. src/parser/hwpx/{reader,section}.rs → parser/hwpx/{zip,reader}.ts. 필수 패키지 항목과 CRC, XML DTD 거부, spine 순서, 인라인 탭과 자동 번호 오프셋, 하위 문단 분리. eq-002의 자동 번호 누락을 수정했다. Rust 비교 HWP 17개와 HWPX 6개 합계 최상위 117문단·120줄·3,139문자 일치. ZIP64·호환 확장·전체 스타일·중첩 개체 의미는 미검증.
- Phase 6·10 텍스트 화면, 이전 bf0d487. 앱은 apps/studio-web에 있다. Worker 교체는 원본 wasm-bridge.ts의 loadDocumentAtomically와 같이 새 입력 성공 후 전환한다. Windows Playwright Chromium·Firefox·WebKit 및 Edge 개발 모드에서 열기, 드롭, 검색, 확대, 오류 후 기존 문서 유지, 모바일 폭과 종료를 검사했다. WebKit 로컬 blob 요청을 외부 요청으로 오판한 검사를 동일 origin 및 GET 판정으로 고쳤다. 렌더링 동등성 미검증.

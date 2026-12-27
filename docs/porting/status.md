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
- Phase 3–5 표, 이전 fc7584a. src/parser/control.rs·hwpx/section.rs와 model/line_seg_tags.rs를 대조했다. #10191·#10379·#10723 입력으로 빈 run 경계와 #8939의 구역별 플래그 처리를 수정했다. Windows verify:full 단위 28건, 기초 비교 254건, HWP 19개 및 HWPX 8개 최상위 124문단·124줄과 표 85개(중첩 56개)·셀 1,217개(병합 47개)의 주소·크기·머리글·테두리 ID·셀 문단 텍스트 일치. 브라우저 3종 재검증. 표 배치·셀 내부 줄·영역 속성은 미검증.
- Phase 3 표 조회, 이전 8858ffa. src/model/table.rs → packages/core/src/model/table-grid.ts. #2722·#4264의 선형 주소와 u16 포화, 나중 셀 우선 순서를 반영했다. pnpm verify:full에서 표 85개 1,505칸 소유자 일치. 비정형 표 100개를 두 저장 방식으로 검증했다. 대형 희소 표는 원본의 일부 조회 생략과 차이가 있다.
- Phase 3–5 표 여백, 이전 91c5f80. src/parser/control.rs·hwpx/section.rs와 src/model/table.rs를 model/section.ts 및 두 본문 파서로 이식했다. #1772·#2070·#5301·#6619의 여백과 영역 처리, 행 주소 보정 순서를 검증했다. Windows verify 33건, Rust 비교 29문서 88표·1,232셀의 저장 여백과 유효 여백, 페이지 분할 방식, 테두리 ID, 3개 영역 일치. 선 종류와 실제 배치는 미검증.
- Phase 3–5 이름 있는 스타일, 이전 b9e24a1. src/parser/doc_info.rs 및 hwpx/header.rs의 Style을 model/style.ts에 통합했다. #1058 부호 있는 언어 ID와 #2839 양식 잠금, 원본 바이트 보존을 검사했다. Windows verify 35건, test:text 29문서 622개 스타일 8개 필드 일치. 글자·문단 모양 참조 대상은 다음 단계다.
- Phase 3–5 글자 모양, 이전 34f3570. src/parser/doc_info.rs·hwpx/header.rs 및 serializer/hwpx/char_shape_tables → model/style.ts와 두 헤더 파서. #10416 중복 취소선, #2695 그림자, #4155 음영과 #4161 기본 장평을 반영했다. Windows verify 37건, test:text 29문서 493개 글자 모양의 29개 필드가 일치했다. 실제 글꼴 선택과 글자 폭은 미검증.
- Phase 3–5 문단 모양, 이전 21815d9. src/parser/doc_info.rs·hwpx/header.rs·hwpx/mod.rs의 여백과 줄 간격, 정렬과 참조를 이식했다. #4898·#6875·#7816의 버전별 CHAR/HWPUNIT 처리와 홀수 줄 간격 복원을 검사했다. Windows verify 39건, test:text 29문서 문단 모양 784개의 14개 필드 일치. 줄 보호·문단 보호 비트, 실제 조판 미검증.
- Phase 3·8 용지, 이전 2aff25a. src/model/page.rs·renderer/page_layout.rs 및 양쪽 본문 파서에 대응하는 PageDef, pageAreas, pageLayout을 추가했다. #1166 가로 방향, 맞쪽 제본, 과대 여백 복구를 검사했다. Windows verify 42건, 29개 구역 × 3 DPI × 2개 쪽 번호에서 용지와 헤더·본문·푸터 영역 일치. 실제 쪽 수나 내용 배치를 검증한 값은 아니다.
- Phase 6·10 본문 서식, 이전 7877f86. src/model/paragraph.rs의 char_shape_id_at 및 char_shape_runs에 맞춰 model/text-runs.ts에서 제어 슬롯과 서로게이트를 건너뛴다. 29문서 최상위 문자 3,306개의 모양 ID가 일치했다. Windows verify 43건 및 Chromium·Firefox·WebKit에서 서식 경계 검색과 문서 교체 통과. 웹 텍스트 보기의 글자 크기·색·장식과 정렬은 브라우저에서 표시하며 원본 조판은 미완료다.
- Phase 10 표 보기, 이전 7b50e0a. apps/studio-web/src/table-view.ts와 Worker가 파싱된 셀과 문단 소속을 사용한다. Windows verify 43건, Chromium·Firefox·WebKit에서 병합 머리글·중첩·101행 검색·80문단 창과 basic-table-01.hwpx의 실제 표 표시를 확인했다. 원본 색과 선, 실제 쪽 배치, 구간 밖 병합 시작점은 재현하지 않는다.
- Phase 3·5 표 내부 문단, 이전 9657d4a. hwpx/mod.rs·section.rs와 model/paragraph.rs의 기본 모양 및 빈 셀 처리를 적용했다. 자체 MIT 입력 tests/fixtures/empty-cell.mjs 추가. 원본 29개와 합성 1개의 셀 내부 1,318문단·105,402문자·316줄을 최상위와 같은 필드로 비교했다. verify 44건 통과. 참조 생략을 0번으로 보던 기존 중앙 정렬 테스트가 실패하여 명시적 0번과 생략을 모두 검증하도록 수정하고 브라우저 3종 통과.
- Phase 8 다단 영역, 이전 63d5cf5. src/parser/body_text.rs 및 hwpx/section.rs 단 정의와 renderer/page_layout.rs의 배치 순서를 구현했다. #8406 과거 1단 구분선, #10074·#7282 입력 추가. Windows verify 47건, 원본 32개 및 합성 1개에서 단 정의와 96 DPI 홀짝 배치 66건(다단 정의 4개), 용지 영역 198건 일치. 문단의 실제 단 이동은 미구현이다.
- Phase 6 공개 조회 API, 이전 0cd28bd. src/wasm_api.rs 및 DocumentCore commands/text_editing·queries/rendering → packages/core/src/api/hwp.ts. Windows verify 49건, 원본 32개와 합성 1개를 DocumentCore로 열어 최상위 170문단의 길이·전체/부분 문자열·범위 오류와 구역별 용지 JSON을 비교했다. 형식·구역 수·스타일은 원본 모델과 대조했다. 실제 WASM 호출, 페이지 렌더링과 편집 API는 미검증이다.
- Phase 16 반복 로드 측정, 이전 3ee0911. pnpm verify:full 통과 후 같은 해시의 33개 입력을 660회 열고 해제해 반복별 문단 수와 GC 후 사용량을 확인했다. 수치는 docs/verification/benchmarks.md에 남겼다. 장기 누수 판정은 보류했다.
- Phase 7 언어 및 글꼴, 이전 c502e57. src/parser/hwpx/header.rs → parser/hwpx/fonts.ts 및 renderer/style_resolver.rs → renderer/language.ts. Windows verify 51건. test:text에서 HWP·HWPX 744개 글꼴 선언과 1,112,064개 Unicode 스칼라의 문자별 언어 분류를 원본에 대조했다. 중립 문자 문맥, 대체 글꼴과 실제 폭은 별도 항목이다.
- Phase 7·10 글꼴 표시, 이전 bf85100. renderer/composer/stored_lines_runs.inc.rs의 중립 문자 상속과 언어별 글꼴 선택을 연결했다. Windows verify 52건과 Chromium·Firefox·WebKit에서 한글·영문 글꼴 CSS, 자간, 서식 경계 검색, 외부 요청 부재를 확인했다. 운영체제가 그린 실제 글꼴 및 전통 글꼴용 구두점 선택 규칙은 미검증이다.
- Phase 8 초기 줄 조합, 이전 a4b5395. src/renderer/composer/stored_lines_runs.inc.rs → packages/core/src/renderer/layout/lines.ts. 실제 32개·합성 1개에서 1,503문단 3,656줄의 8개 필드를 Rust compose_paragraph와 비교해 차이 0건. Windows pnpm verify:full, 단위 55건, Rust 모듈 36건, 기초 대조 254건, Chromium·Firefox·WebKit 통과. CI YAML 구문만 로컬에서 확인했다. 전체 쪽수·글꼴 실측·페이지 시각 비교는 미검증이다. 다음은 docs/next-steps.md 참조.
- Phase 5·8 저장 줄 좌표, 이전 6a49242. parser/hwpx/section.rs와 model/paragraph.rs(#5961·#7190·#7526) → reader.ts, zip.ts, lines.ts. ZIP 생산자 정보 누락으로 16유닛 보정이 빠지던 문제를 해결했다. 실제 35개·합성 1개에서 Rust 문서·API 비교 및 1,638문단 3,796줄의 시작 위치와 조합 결과 일치. Windows verify 57건 통과. 720회 열기 후 GC 기준 힙 7,412,632→7,911,232바이트. 제어만 있는 문단의 논리 개체와 개행 뒤 표 소유권은 후속 검증한다.
- Phase 4·5·8 인라인 표, 이전 1e9fe42. control/shape.rs, hwpx/section.rs, composer/stored_lines_runs.inc.rs(#6300·#7165·#8480) → body-text.ts, reader.ts, lines.ts. 표의 본문 위치·높이와 강제 개행을 처리한다. 합성 7문단의 줄 차이 7→0. 실제 39개·합성 2개의 7,415문단 9,798줄과 표 위치·높이·글자 취급 여부 일치. Windows verify:full 58건, 36개 문서 구조 비교, 3종 브라우저 통과. 720회 열기 최대 RSS 136,624 KiB. 캡션과 그림이 섞인 표는 미검증.
- Phase 7·8 줄 내부 글자 모양과 언어, 이전 e6b5392. composer/stored_lines_runs.inc.rs(#915) → renderer/layout/lines.ts, renderer/language.ts. 동일 위치의 최종 글자 모양, 이체자 선택자, 서식별 중립 문자 상속을 반영했다. 41개 입력 9,798줄에서 22,109구간의 문자열·글자 모양 ID·언어 일치. Windows verify 60건과 Chromium·Firefox·WebKit 통과. 글꼴 폭과 물리 페이지는 미검증.
- Phase 7·8 문단 줄바꿈 규칙, 이전 544c2ad. parser/doc_info.rs, parser/hwpx/header.rs 및 mod.rs, composer/line_breaking.rs → doc-info.ts, para-shape.ts, reader.ts, line-breaking.ts. 문단 참조 생략 시 한글 단어 설정이 달라지던 문제를 수정했다. Windows verify:full 통과, 문단 모양 910개 비교. 검증 전용 build.rs로 원본 비공개 함수를 읽어 스칼라 1,112,064개에서 금칙 두 종류와 자동 간격 4쌍의 적용 여부 일치. 반복 처리 개선 후 verify 64건과 test:lines 재확인. 줄 폭에 따른 재조판은 남아 있다.
- Phase 7 장치 폭과 탭 위치, 이전 2d24bcc. renderer/layout/text_measurement.rs(#7702·#6800) → measurement.ts. 공백·일반 글리프의 서로 다른 장치 격자 반올림, 음수 자간, 탭의 우측 경계와 자동 간격을 확인했다. Windows verify 66건 및 test:lines 통과. 4,440개 Rust 수치 대조에서 폭·자간은 1e-12px 이내, 탭 튜플 일치. 16px·장평 98%·자간 -10% 합성 100만 회 27.03ms, 최대 RSS 59,076 KiB. 실제 글꼴 측정은 미포함.
- Phase 4·5·7 탭 정의, 이전 05fb7b0. parser/doc_info.rs, parser/hwpx/header.rs, style_resolver.rs(#2857·#3551·#8160) → doc-info.ts, tabs.ts, measurement.ts. HWP의 잔여 바이트 기준 읽기, HWPX 홀수 위치 복원과 선 종류를 대조했다. 38문서 95개 정의 369개 탭 일치. Windows verify 68건 및 43개 입력 9,906줄 일치. 760회 열기 최대 RSS 136,192 KiB. 본문 탭 확장 정보 및 선 그리기는 후속 작업이다.
- Phase 4·5 본문 탭, 이전 049c040. parser/body_text.rs 및 parser/hwpx/section.rs(#1892·#7170) → body-text.ts, reader.ts, tabs.ts. 7워드 확장 데이터를 순서대로 보존하고 0폭과 폭 미지정을 구별한다. Windows verify 70건, 43개 입력의 탭 확장 134건과 9,906줄 비교 일치. 760회 열기 최대 RSS 136,992 KiB. 다음은 채움선의 실제 양 끝점 계산이다.
- Phase 7 탭 채움선, 이전 0b9aedb. renderer/layout/text_measurement.rs(#5799·#7292) → measurement.ts. 수동 지정, 쪽 번호, 채움 없음 및 후속 내용에 따라 좌표를 계산한다. Windows verify:full 단위 71건, 원본 문서·합성 입력 43개 줄 비교, 측정 4,584건 및 브라우저 3종 통과. 연속 탭 10만 개를 3회 예열 후 10회 처리한 합성 측정에서 별도 색인 배열 방식 88.43ms·155,460 KiB, 역순 순회 방식 68.85ms·151,772 KiB. 실제 선 그리기는 미구현.
- Phase 7 문자 좌표, 이전 ae9f253. text_measurement.rs와 inline_right_tab.rs(#5872·#7170) → positions.ts. 글자별 실측 폭을 받아 저장 탭, 자동·명시 탭 및 우측 정렬 블록을 배치한다. Windows verify 72건, 수치 대조 5,384건 중 원본의 독립 문자 폭을 입력한 800건은 1e-9px 이내였다. 기본 탭 포함 9만 문자 20회 50.36ms·최대 RSS 75,064 KiB. 실제 폰트 선택·자모 측정은 별개다.
- Phase 7 한글 자모, 이전 df0ea77. conjoining_jamo.rs와 text_measurement.rs → jamo.ts, positions.ts. 글꼴 측정 함수를 주입해 한글 조합의 첫 스칼라에만 폭을 부여한다. 원본에서 개별 조합의 폭을 받아 48개 사례의 조합 문자열·인덱스·독립 중종성·좌표를 대조했다. Windows verify 74건, 수치 비교 5,432건 통과. 10만 스칼라 15회 합성 측정에서 배열 공유 전후 153.57→153.43ms, 최대 RSS 113,780→107,304 KiB. 독립 자모의 실제 글꼴 선택은 미구현.
- Phase 10 혼용 간격 표시, 이전 858ebc5. model/style.rs와 composer/line_breaking.rs → style.ts, language.ts, reader.worker.ts 및 styled-text.ts. 검색과 원문에 공백을 추가하지 않고 원본 간격을 CSS로 표시한다. Windows verify:full 75건, 브라우저 3종에서 검색 영역과 확대 후의 CSS 간격 검증. 브라우저 자동 줄바꿈 차이는 docs/known-issues.md에 기록했다. 근거는 docs/pr/stored-lines.md 참조.
- Phase 5·8 HWPX 그림 위치, 이전 9871292. model/paragraph.rs와 parser/hwpx/section.rs(#7190·#8441) → section.ts, reader.ts, lines.ts. 텍스트가 없는 줄의 인라인 표·그림을 문단부호로 이동시키지 않고 혼합 문단의 개행 뒤 그림을 감지한다. Windows verify 76건, 45개 입력 7,646문단 10,061줄, HWPX 그림 앵커 22개 일치. 38개 입력 100회 줄 합성 최대 RSS 102,448 KiB. 그림 데이터와 HWP 그림 위치는 미검증.
- Phase 4·5·8 그림과 글자 겹침, 이전 364ee9a. parser/control/shape.rs, control.rs, hwpx/section.rs와 inline_control_projection.inc.rs → body-text.ts, reader.ts, lines.ts. #8441 HWP 그림 입력에서 제목 첫 글자 2개 누락을 찾아 tcps 해석과 표시 구간 삽입으로 수정했다. HWP·HWPX 겹침 표본도 추가했다. Windows verify 79건. 48개 입력 7,758문단 10,190줄 22,947구간, 그림 위치 47개와 겹침 74개 일치. 38개 본문 100회 줄 조합 최고 RSS 105,904 KiB. 겹침의 별도 평문과 시각 출력은 남아 있다.
- Phase 8·10 읽기용 겹침 평문, 이전 93bdb05. composer/pua_surface.inc.rs와 model/control.rs → reading.ts, reader.worker.ts. HWP 전용 표지 제거, 자릿수 해석과 네모 숫자 변환. 48개 입력에서 겹침 74개의 평문과 읽기 결과 일치. Windows verify 81건 및 3개 브라우저 검색 통과. 줄 조합 100회 최대 RSS 106,392 KiB. 한컴 기호와 실제 겹침 도형은 별도 작업이다.
- Phase 8·10 기호 읽기, 이전 72dc237. renderer/hancom_pua.rs, layout/paragraph_layout.rs, parser/tags.rs와 composer/pua_surface.inc.rs → renderer/symbols.ts. 원본 pua_to_text_surface의 단일 스칼라 1,112,064개 전수 비교에서 변환 186개와 나머지 원문 유지 일치. Windows verify:full 82건, Rust oracle 36건과 3개 브라우저에서 #8441 제목 2개 검색 통과. 측정은 docs/verification/benchmarks.md 참조. 본문 조판 이후의 body_text_surface와 실제 글꼴은 별도다.
- Phase 7 언어별 글자 수치, 이전 5c847e0. style_resolver.rs → language.ts. Windows verify 83건. test:lines 48개 입력에서 원본 resolve_styles 96 dpi의 11,480개 언어 슬롯에 대해 크기·자간·장평·글자 위치 일치. 38개 입력 575개 글자 모양의 7개 슬롯 100회 계산 11.88 ms, 파싱 포함 최고 RSS 89,348 KiB. 글꼴 프로그램의 실제 전진폭은 미검증.
- Phase 7·10 첨자, 이전 2fb8f21. renderer/script_metrics.rs → script-metrics.ts 및 웹 스타일. Windows verify:full 84건. 세 조판 규칙과 첨자 조합 4개, 부호 있는 위치 256개를 조합한 3,072건 일치. WebKit에서 상대 크기 7.68px가 9px로 바뀌어 CSS 픽셀과 확대율을 사용했다. 브라우저 3종의 HWPX 합성 테스트 통과. 38개 표본의 글자 모양 575개에는 첨자 없음. 7슬롯 수치와 위치 계산 100회 15.41 ms, 최고 RSS 86,572 KiB.
- Phase 7·10 첨자 통합 검증, 이전 2683358. 원본 #6029 및 docs1269 HWPX 두 개와 styledFixture의 글자 모양을 Rust와 비교했다. Windows verify 84건, test:lines 51개 입력 7,920문단 10,397줄 23,440구간 11,914언어 슬롯, 실제 두 문서의 첨자 크기·이동과 합성 검색을 브라우저 3종에서 확인. 별도 빈 compose 입력 1건은 원본과 불일치해 docs/known-issues.md에 기록했다.
- Phase 7 첨자와 공백 폭, 이전 6d5aa76. renderer/mod.rs와 layout/text_measurement.rs → script-metrics.ts. #5756 글자와 기본 탭의 기준 크기를 구별하고 반각 공백의 상속·재조판 규칙을 이식했다. Windows verify 85건, test:lines 51개 입력, 측정 6,968건 중 신규 분기 1,536건 일치. 적용 대상 글꼴의 실제 전진폭 측정은 다음 단계다.
- Phase 4·5·7·8·10 통합 확인, 이전 구현 6ca03bb. 고정 SHA와 최신 devel 동일. Windows Node 22.23.4에서 pnpm verify:full 통과. TS 85건, Rust 비교 254건, HWP 템플릿 17개, 구조 38개와 저장 줄 51개 대조. Chromium·Firefox·WebKit E2E 통과. 자식 없는 compose 태그 불일치 1개는 별도 재현했고 보호 HWP #5756 및 시각 비교는 미검증이다. docs/pr/stored-lines.md와 docs/next-steps.md 참조.
- Phase 7 정적 글꼴, 이전 5da2da5. native_pua_fonts.rs의 글리프 인덱스와 hmtx 접근을 renderer/fonts/sfnt.ts로 이식했다. Windows verify 87건. 원본 ttf-parser 0.25.1로 Noto Sans KR, Symbols 2, RHWPPublicBatang, RHWPOldHangul의 유니코드 전 범위를 검사해 매핑 35,299개 일치. 기존 PR 표의 포맷 오류도 수정했다. 가변 글꼴과 조합은 미지원.
- Phase 7·8 정적 글꼴과 줄 연결, 이전 dda411b. #5756·#7084 관련 layout/text_measurement.rs의 기본 전진폭을 static-line.ts에 연결했다. Windows verify 90건, test:fonts에서 글리프 35,299개 및 탭 제외 35,298개 누적 위치가 일치했다. 선택한 네 글꼴을 직접 주입하며 원본 전체 글꼴 선택이나 문맥 조합은 미검증이다.
- Phase 8·9 저장 줄 본문 페이지, 이전 840240d. layout/text-pages.ts와 text-paint.ts에 단일 단의 저장 줄·명시 나눔과 SVG·Canvas를 연결했다. Windows verify 92건, test:pages 합성 HWPX 2쪽 13자 일치. 세 브라우저 SVG는 픽셀 차이 0, 원본 SVG 대 Canvas 교차 검사는 실패. docs/pr/text-pages.md 참조.
- Phase 11 문단 교체, 이전 fe3a7ec. model/paragraph.rs → document-core/commands/paragraph.ts. Windows verify 95건, test:edits 480건 비교 일치. 편집 후 원본 줄 출력 차단. 코어 전역 검사에서 상대 JS 경로를 식별자로 판단하던 문제 수정. docs/pr/editing.md에 제약 기록.
- Phase 11 문단 이력, 이전 30b8bcd. history.ts에서 선택 방향과 서식, 탭, 저장 줄 유효성을 복구한다. Windows verify 98건, 원본 대조 480개 사례에서 변경이 있는 경우 실행 취소·재실행 결과를 비교했다. 12만 문자 교체 및 복원 통과.
- Phase 12 새 텍스트 HWPX, 이전 3deda21. serializer/hwpx/mod.rs, static_assets.rs 및 section.rs → serializer/hwpx/plain.ts와 웹 preview.ts. 패키지의 미리보기 PNG 누락을 발견해 실제 텍스트로 생성했다. Windows verify 100건. test:roundtrip 5개 111문단에 대해 원본 패키지 검사, Rust 열기·저장 및 TS 재열기 통과. 한컴 앱과 기존 문서 보존은 미검증.

- Phase 13 초기 작성 화면 (직전 f9aa155). studio-web의 새 문서 입력, 워커 본문 재검사, 다운로드와 재열기. 100개 테스트 및 브라우저 3종 통과. 기존 문서 편집은 미구현.

- Phase 14 실험판, 직전 844f9c6. apps/studio-desktop/src/main.ts가 웹 빌드를 공유한다. 시작 시 최상위 await와 ready 사이의 대기를 제거했다. Windows pnpm test:electron 통과. 상세 측정과 제한은 docs/architecture/electron.md에 기록했다.

- Phase 8 공백 처리, 직전 e79b6ad. composer.breaking의 선행 공백·압축·개체 뒤 줄 끝과 허용량을 이식했다. Windows verify 101건, test:text 38개 입력, test:lines 51개 입력 및 공백 4,320건 대조 통과. 다음은 낱말과 줄 채우기 연결.

- Phase 14 저장 결과, 직전 7d79854. preload.cts에서 다운로드 결과만 전달한다. Windows Electron 저장 취소와 재시도, 종료 경고, 본문 확인 및 웹 3종, verify 101건 통과.

- Phase 14 CI, 직전 b54c805. .github/workflows/electron.yml에 Windows·macOS·Linux 실행을 구성했다. YAML 파싱과 Windows 명령을 로컬 확인했다. 원격 Actions와 다른 OS 실행은 미검증.

- 검증 도구, 직전 133a069. scripts/project/module-imports.mjs에서 Acorn으로 정적 의존성과 런타임 식별자를 확인한다. 주석을 호출로 잘못 인식하던 문제와 주석 사이 동적 import 회귀 검사 통과. 제품에는 포함하지 않는다.

- Phase 11 문단 분할·병합, 직전 2f29499. model/paragraph.rs의 split_at, merge_from을 commands/paragraph.ts에 이식했다. 원본과 비교해 마지막 빈 문단을 병합할 때 불필요한 글자 모양을 추가하던 오류를 수정했다. verify 104건, test:edits 분할·병합 16건과 교체 480건 통과.

- Phase 11 범위 이력, 직전 90b3895. history.ts의 ParagraphRangeEditor에서 제어 없는 여러 문단 교체와 실행 취소·재실행을 지원한다. verify 105건, 원본 문단 연산 조합 512건, 새 HWPX 왕복 6개 114문단 통과.

- Phase 9 시각 검증, 직전 6ae0d41. 입력·글꼴 해시와 환경·차이 영역을 기록하고 수동 render-diff.yml을 구성했다. Windows verify 105건과 YAML 파싱 통과. 세 브라우저의 두 쪽에서 SVG 일치, SVG 대 Canvas 교차 검증은 6개 중 4개 실패. 상세는 docs/pr/text-pages.md.
- 종합 확인. Windows pnpm verify:full 통과(시각·왕복·브라우저·Electron은 별도 실행). 직접 대조한 편집은 교체 480, 분할과 병합 16, 범위 512건이다. 전체 기능 동등성은 미확인이고 lastVerifiedCommit은 비워 둔다.

- Phase 8 긴 낱말 줄 채우기. 기준 69efa592의 fill_one_interval에서 커닝 세션이 없는 문자 분할 경로를 이식했다. verify 106건, test:lines 51개 입력과 실측 폭·간격 경계 2,520건 일치. 문단 전체의 토큰 판정은 남았다.

- Phase 8 측정 후 분할, 직전 c683927. layoutOverflowWord는 제어 없는 한 낱말에 한해 편집 후 새 줄별 문자 배치와 스트림 시작 위치를 계산한다. verify 107건 및 실측 글꼴 3개 36조합 통과. 기존 페이지의 세로 위치는 재생성하지 않는다.

- Phase 8 낱말 폭 수용 판정, 직전 eb5b3c2. fitTextToken에서 공백 절감, 음수 자간, 커닝 보정값, 줄 너비 허용량을 분리했다. 검증용 Rust 측의 소유권 오류 수정 후 verify 108건, test:lines 51개 입력과 폭 판정 3,888개 조합 일치.

- Phase 8 낱말 경계, 직전 f519673. canBreakBeforeToken, canBreakAfterToken의 한글·기호·금칙·공백·개체 조합 2,000건이 Rust와 일치했다. verify 109건, test:lines 통과. 실제 낱말 생성, 연속 공백의 줄 배치와 세로 조판은 남았다.

- 검증 정리, 직전 736fba4. scripts/verification/lines.mjs에서 4가지 줄 규칙 대조의 실행 및 결과 수 검사를 공유한다. Windows pnpm verify:full 통과(109개 단위 테스트, 51개 줄 비교 입력, 12,728개 공백·분할·폭·경계 조합, 편집 1,008건). 웹 Chromium·Firefox·WebKit 및 Electron 별도 통과. SVG 대 Canvas 교차 비교는 이번 재실행 범위 밖이며 기존 실패 유지.

- 원본 추적, 직전 6d14eb5. 신규 커밋 13개를 병합 PR #10936과 연결했다. 수식 화면·인쇄 영향과 남은 비교를 docs/upstream/changes.md에 기록했다. 기준은 69efa592 유지.

- Phase 9 SVG·Canvas 교차 비교, 직전 2d1d456, 원본 69efa592. #2771 관련 SVG textLength를 text-paint.ts에서 Canvas에도 반영하고 text-canvas.ts로 웹 뷰포트와 글꼴 배율을 맞췄다. Windows pnpm verify 110건, Chromium·Firefox·WebKit별 pnpm test:visual 통과. 합성 문서 1개 2쪽에서 각 브라우저의 원본 SVG 대 Canvas, SVG 대 SVG, 원본 좌표 재생 대 Canvas 모두 RGB 차이 0픽셀이다. 다음은 다른 배율과 실제 문서, 원본 WASM Canvas 검증이다.

- Phase 5 글자 겹침 조사. 기준 69efa592의 자식 없는 compose에 대해 verify 111건 통과. scripts/verification/compose.mjs는 별도 6개 입력에서 4개 일치, 자체 닫힘 2개 불일치로 실패한다. 2024 요소 스키마에는 charPr가 필수다. 2011 한컴 생성 재현은 미확인이다. 제품의 텍스트 보존 동작 유지. docs/verification/compose.md 참조.

- Phase 8 낱말 경계, 직전 b8ede0e. 69efa592의 composer/line_breaking.rs를 line-breaking.ts로 이식했다. pnpm verify 113건 통과. 검증 복사본의 tokenize_paragraph와 15개 문자열 × 영문 4모드 × 한글 2모드의 종류·시작·끝 일치. 줄 배치, 실제 문서의 인라인 객체와 재량 하이픈 비교는 남았다.

- Phase 8 단일 너비 줄 채우기, 직전 1f68177. 69efa592의 fill_lines를 flow.ts로 부분 이식했다. 낱말 경계 2,208건, 원본 측정값으로 탭 제외 2,112건의 줄 범위·최대 크기·강제 개행 일치. 긴 영문 앞 금칙 꼬리 재시도 16건을 수정했다. pnpm verify 116건 통과. 글꼴 연결, 탭, 커닝, 다중 구간 미검증.

- Phase 8 기본 탭 격자, 직전 ace0910. 69efa592의 TabFill::default_only와 fill_one_interval을 flow.ts에 연결했다. pnpm verify 117건, pnpm test:flow 3,840건 일치. 사용자 지정 탭과 오른쪽 정렬 탭은 미구현이다.

- Phase 8 정적 글꼴 문단 배치, 직전 052285f. 69efa592의 text_measurement.rs와 line_breaking.rs에 대응하는 static-line.ts에서 일반 문단의 글리프와 원본 스트림 위치를 반환한다. pnpm verify 118건과 Noto Sans KR 혼합 문단 180건 통과. Windows 3개 브라우저 E2E 및 기존 2쪽 시각 비교, HWPX 재열기, Electron 실행 통과. 세로 조판, 자동 간격, 제어가 섞인 문단은 미연결이며 needsReflow를 유지한다.

- Phase 8 생성 입력 회귀, 직전 042fe6b. pnpm verify:full은 042fe6b 소스에서 성공했다. 이후 검증기만 분리하고 tests/unit/flow.test.mjs에서 고정 시드 1,000개 문단의 문자 보존을 검사했다. pnpm verify 119건, pnpm test:flow 3,840건 통과. 추가 Rust 비교는 184건 일치 후 중단, 816건 미검증이다.

- Phase 8 원본 검증 중단 분리, 직전 432965b. 기준 69efa592. 검증 복사본의 fill_one_interval 전이 관측과 공통 입력 생성기를 추가했다. pnpm verify 119건, pnpm test:flow 3,840건 일치. 별도 --generated는 1,000건 모두 검사해 줄 997건 일치, 3건 원본 결과 없음으로 실패했다. 이전 미검증 816건 중 813건 일치.

- Phase 8 한글 자동 간격, 직전 7863d90. 69efa592 leading_gap을 flow.ts와 static-line.ts의 토큰 폭, 재시도, 스칼라 분할과 위치에 반영했다. pnpm verify 120건, test:flow 3,840건, test:fonts 혼합 문단 504건 통과. 커닝과 세로 조판은 별도다.

- Phase 8 세로 줄 메트릭, 직전 4a7d173. 69efa592 line_breaking.rs의 일반 줄 높이·기준선·줄 간격 4종은 vertical.ts와 원본 600건 일치했다. style_resolver.rs의 문자 단위 및 물리 여백 변환은 #7816 기준 단위 테스트만 수행했다. pnpm verify 122건, test:flow 수평 3,840건 일치. 페이지 배치와 개체 행은 별도 검증한다.

- Phase 8·9 편집 후 재조판과 페이지 분할, 직전 6cacf37. 기준 69efa592. reflow-pages.ts에서 단일 단 텍스트와 편집기 스냅샷을 배치한다. 반각 공백 누락으로 인한 8.85px 차이를 수정했다. pnpm verify 123건, 원본 SVG 대비 저장 2쪽·편집 2쪽·100문단 자동 분할 3쪽과 Windows 3브라우저 픽셀 검증 통과. 표·그림·제어 및 복합 정렬은 미연결.

- Phase 7·8 커닝, 직전 581d224. 69efa592 renderer/kerning.rs #4968. pairs.ts는 Latin 기본 언어 GPOS 가로 PairPos를 읽고 static-line.ts와 flow.ts는 스타일·글꼴·줄 경계에서 보정을 끊는다. 로컬 검증 125건, Rust 동일 버전 rustybuzz와 2,740쌍 폭 변화 일치. 원본의 전체 커닝 허용 조건과 합자·문맥 조합은 미구현.

- Phase 8 병합 표 배치, 직전 5503ce3. 기준 69efa592 height_measurer.rs, layout/table_layout.rs, model/table.rs #1716. renderer/layout/table-grid.ts에 셀 폭·높이, 여백, 전이적 병합 행 범위, 머리행 반복 및 페이지 기준점 배치를 추가했다. pnpm verify 129건. pnpm test:tables에서 열 폭·행 높이 제약·병합 범위 99건, 머리행 396건 일치. 행 단위 나눔·기준점 배치는 TS 테스트로만 확인했다.

- Phase 13·14 새 문서 미리보기, 직전 c55c943. 웹과 Electron의 draft.ts, preview.ts가 fillTextLines로 만든 같은 축소 이미지를 표시·저장한다. 저장 취소 후 다시 그려지면 바이트가 달라져 동일 본문의 캔버스를 재사용했다. Windows pnpm verify 129건, verify:full, roundtrip 6건, Electron 및 브라우저 3종 E2E 성공. WebKit 파일 열기는 빌드와 병행한 1회에서 시간 초과 후 직렬 재실행에 통과했다. 원본 페이지 조판 미리보기는 미연결이다.

## 2026-12-27 확인 범위

직전 9c32acf. 기준 69efa5927189d0601b3902212e0664fe220eaad8. pnpm verify:full 통과. 별도 pnpm verify 129건, HWPX 재열기 6건, Windows Electron 실행·저장 취소·재시도, Chromium·Firefox·WebKit E2E 및 합성 7쪽의 시각 비교 63건 통과. WebKit에서 동시 빌드 중 시간 초과 1회가 있어 전체 브라우저를 직렬로 다시 실행했다. 원격 CI, macOS·Linux, 실문서 전체 페이지의 동등성은 미검증이다.

원본 비교를 완료하지 못한 생성 입력 3건은 정규 검증과 별도 집계한다. node scripts/verification/flow.mjs --generated는 상태 반복을 감지해 1을 반환한다. 자체 닫힘 겹침 글자 차이는 docs/verification/compose.md에 있다. 표의 내부 분할 및 개체 배치·표시, 원문 보존 저장, 기존 문서 편집 화면 연결은 다음 과제다.

- 5390fc7 이후 #10917 회귀 검사. 69efa59271 기준 pnpm test:pages 7쪽과 pnpm verify 129건 통과. 실제 HWP 3개에서 연결 개체 문단 편집은 지원 전이다. docs/upstream/issues.md에 별도 원본 PR과 대조할 11건을 기록했다.

- Phase 8–9, 이전 b98e403. 69efa59271의 parser/control.rs와 parser/hwpx/section.rs를 따라 HWP LIST_HEADER와 HWPX tc/subList의 셀 수직 정렬을 읽는다. renderer/layout/table_layout.rs 관련 단독 인라인 표 텍스트를 reflow-pages.ts에서 배치한다. tests/fixtures/flow-table.mjs의 가로·세로 병합 셀과 표 앞뒤 글리프 10개의 Rust SVG 좌표 오차 0px. pnpm verify 130건, test:tables 99+396건, test:pages 생성 HWPX 4개 8쪽 통과. Chromium·Firefox·WebKit 각 24개 픽셀 비교 차이 0. Node 22.23.4 Windows, 이 한 쪽의 파싱 후 재조판 100회 예열 뒤 1,000회 88.3ms, 프로세스 최고 RSS 71,548KiB. 누수 및 대용량은 미판정.
- 테두리·배경과 세로쓰기, 혼합 개체, 셀 내부 페이지 분할은 미검증이다. #10910·#10911·#10916·#10940은 해결 판정 전이다. 다음은 텍스트와 표가 공유하는 줄에서 개체 위치와 높이 계산이다.

- Phase 8–9, 이전 95944e4. 기준 69efa59271의 renderer/layout/paragraph_layout.rs 및 layout.rs에 따라 일반 재조판의 양쪽·배분·나눔 정렬, 본문 오른쪽 클립을 이식했다. Chromium의 소수점 원점과 Firefox의 viewBox 내부 변환을 반영했다. pnpm verify 131건, test:pages HWPX 7개 11쪽, Windows Chromium·Firefox·WebKit 각 33건 변경 픽셀 0. 새 정렬 633글리프의 최대 좌표 차이 4.55e-13px 이하. 저장 줄 정렬, 특수 필드와 탭, 압축 한도와 글자별 추적 간격은 추가 검증 대상이다.

- 패키지 검증, 이전 a5af36c. @tshwp/core@0.0.0은 private 유지. Windows Node 22.23.4 npm 10.9.9에서 pnpm test:package로 99개 파일(압축 80,589바이트, 해제 300,798바이트, 의존성 별도)의 npm tarball을 독립 소비자 프로젝트에 설치했다. 라이선스 및 README 예제 strict 컴파일과 HWPX 첫 문단 조회, pnpm verify 131건 통과. 기존 원본과 직접 비교할 배포 동작은 없다. CI에 검사를 연결했으며 원격 실행과 npm 공개 게시, 스코프 권한 확인은 하지 않았다.

- Phase 6·9, 이전 d634c33. 69efa59271 src/wasm_api.rs의 pageCount와 renderPageSvg를 api/hwp.ts에서 TextPageOptions 지정 시 지원한다. 첫 조회에서 조판 결과를 공유하고 free에서 글꼴 콜백과 결과를 해제한다. npm 설치본의 읽기와 렌더링 예제, pnpm verify 133건, test:pages 7개 11쪽의 공개 API 및 기존 조판 함수 출력 일치와 Rust SVG 글리프 비교 통과. 전체 개체 재현과 WASM 직접 비교는 미검증.

- npm 첫 알파 준비, 이전 83c0f9f. 무료 npm 조직 @tshwp의 소유자는 turbobit이다. @tshwp/core@0.1.0-alpha.1을 public, alpha 태그로 구성했다. 루트와 앱은 비공개다. pnpm verify 133건, pnpm pack:core 독립 설치·타입·텍스트·SVG와 npm publish --dry-run 통과. artifacts/npm/tshwp-core-0.1.0-alpha.1.tgz 81,752바이트. 실제 게시는 2FA 미설정으로 E403, 레지스트리에서 해당 버전은 미확인이다. 2FA 설정 후 등록 여부를 재조회하고 해당 버전과 무결성을 확인한다.

- 2026-12-27, 이전 9cac2bc. 2단계 인증 후 [@tshwp/core@0.1.0-alpha.1](https://www.npmjs.com/package/@tshwp/core/v/0.1.0-alpha.1) 공개 게시 완료. alpha로 게시했고 레지스트리의 alpha 및 latest가 모두 이 버전을 가리킨다. 다운로드한 파일이 로컬 배포본과 바이트 단위로 일치한다. pnpm test:published 새 캐시 설치, 무결성, README strict 컴파일, HWPX 본문 조회와 텍스트 SVG 실행 통과. pnpm test:package와 pnpm verify 133건 통과. GitHub 원격 작업은 하지 않았다.

- Phase 8, 이전 405ddc4. 기준 69efa59271 composer/line_breaking.rs와 layout/paragraph_layout.rs에 맞춰 static-line.ts와 reflow-pages.ts에서 줄바꿈, 연속 및 끝 빈 줄, 기본 탭을 배치한다. #10221의 혼합 표는 별도 범위다. pnpm verify 134건, pnpm test:pages 생성 8개 12쪽, 추가 31글리프 최대 오차 2.28e-13px 이하. Windows 브라우저 3종 픽셀 비교 108건 차이 0. 사용자 탭 정지점과 리더는 재조판 미지원이다.

- Phase 12, 이전 a904907. 기준 69efa59271 serializer/hwpx/mod.rs의 보조 항목 유지 방식을 참고했다. replaceHwpxParagraphs는 편집 전 텍스트를 대조하고 XML의 단일 run·단일 텍스트 요소를 교체해 해당 문단의 저장 줄을 무효화한다. ZIP32의 나머지 스트림은 압축 상태로 복사한다. 원본과 달리 미리보기 텍스트와 기존 PNG도 함께 갱신한다. 서명·복합 편집은 거부한다. 기본 검증 141건, npm 설치본, Rust 왕복 7건 9쪽(기존 문서 수정은 생성 문서 1건) 통과. Windows Node 22에서 100문단 중 마지막을 교체하는 저장·재검사 4회 예열 뒤 20회 89.34ms, 프로세스 최고 RSS 71,964KiB. 한컴 앱과 실제 복합 문서 보존은 미검증. 이전 공개 알파에 미포함.

- Phase 12~14, 이전 78d094b. 공유 Studio에서 기존 단일 구역 HWPX 사본 편집, 취소와 초안 복원, 문단 수 및 파일명 검사, Worker 저장 연결. pnpm verify 141건, Chromium·Firefox·WebKit E2E와 Windows Electron smoke에서 사본 재열기 및 원본 header 보존 확인. 복합 서식과 기존 HWP 저장 미지원. macOS·Linux Electron 미검증.

- Phase 5·8, 이전 40394e1. 생성 HWPX의 선두 가로 구역·단일 단 설정을 보존하고 본문 재조판. pnpm verify 142건, test:pages 9문서 13쪽, Windows 세 브라우저 117건 변경 픽셀 0. 복합 개체·다단·세로 구역 별도 처리 필요.

- Phase 8·9, 이전 3ea50cd. 저장된 줄의 양쪽·배분·나눔 정렬을 재조판과 공유한다. 원본 paragraph_layout.rs와 저장 줄 신규 3건 비교, 최대 좌표 오차 1.71e-13px 이하. pnpm verify 143건, test:pages 12문서 16쪽, 세 브라우저 144건 변경 픽셀 0. 합성 입력 범위다.

- Phase 12·13, 이전 144264a. 여러 서식이 섞인 문단에서 앞뒤 본문이 일치하는 텍스트 요소 하나만 교체. 경계가 모호하거나 여러 요소가 바뀌면 저장 거부. pnpm verify 144건, Rust 왕복 8건 10쪽(혼합 서식 12·16pt 포함), 세 브라우저 E2E 및 Windows Electron 기본 사본 smoke 통과. 혼합 서식 Electron 개별 미검증.

- Phase 12, 이전 6f9df93. 제어 순서가 같으면 태그를 순서대로 재사용하고 달라지면 공통 앞뒤 구간만 보존한다. 중복 삽입으로 원래 탭 속성을 두 번 복제하지 않는다. pnpm verify 145건, Rust 왕복 8문서 10쪽, 혼합 서식의 너비 1730 탭 확장 정보 일치. 편집 범위 내부에서 새로 추가한 제어에는 기본값을 적용한다.

- Phase 5·8·9, 이전 a01d31d. HWPX 문단 기준 위아래 표에 행 분할·병합 블록·머리행 반복을 연결. 원본 typeset/table/scan/runner/row_step.rs와 float_placement.rs 참고. 50행 2쪽 마지막 행은 빈 하단만 줄이면 들어간다. 신규 3건 6쪽 글자 좌표 오차 0, 전체 15건 22쪽 세 브라우저 198회 변경 픽셀 0. verify 147건, test:tables 99+396건. Windows 50행 재조판 10회 예열 후 100회 평균 1.50ms, GC 후 힙 차이 +336080바이트. 셀 내부 분할·표 그리기 미완료.

- Phase 5·8·9, 이전 6cd278f. 문단 기준 위아래 표의 좌·중·우 정렬, 양의 오프셋과 바깥 여백 지원. 첫 조각만 세로 오프셋을 적용하며 표 여백은 매 쪽 예약. Rust float_placement.rs 기준 추가 3건 4쪽 좌표 오차 0. pnpm verify 148건, test:pages 18문서 26쪽, Windows 브라우저 3종 총 234회 변경 픽셀 0. 음수 오프셋 및 종이 기준 앵커 미지원.

- 공개 저장소 devel 첫 실행 96d7a51. Desktop smoke는 3개 OS 통과. Core 실행 52067935153의 Linux WebKit이 제안 파일명의 공백을 밑줄로 바꿔 실패. 앱의 실제 download 속성과 OS·엔진별 제안 이름을 분리 검증한다. Windows pnpm verify 148건과 브라우저 3종 E2E 통과. Linux 재검증은 후속 CI에서 확인한다.

- Phase 4~6, 이전 3d26a9d. 공개 devel Core 52068171869 및 Desktop smoke 52068171766 통과. HwpDocument.isEmptyDocument는 field_query.rs의 일반 제어·본문 유무를 조회한다. section.rs의 Empty/Start 차이를 빈 문서 판정에만 반영하고 기존 compose 출력은 유지. verify 149건, test:text 38문서 288개 본문 문단 및 추가 입력 15건 네이티브 일치. 미인식 제어 및 WASM 예외 형식 미검증.

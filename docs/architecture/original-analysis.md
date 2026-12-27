# 기준 소스 분석

기준 SHA는 docs/upstream.json을 따른다. Cargo 패키지 rhwp 0.9.3은 2021 edition, 최소 Rust 1.93.1이다. workspace에 crates/*, Native 바인딩과 도구가 있다. 기본 기능에는 WASM API, PDF import 및 코덱, 네이티브 웹폰트 다운로드가 포함된다. 비교 도구는 필요한 파서만 호출하고 기본 기능을 끈다.

src/parser/mod.rs의 detect_format과 parse_document_inner_unsealed는 HWP5, HWPX, HWP3, HML 등의 진입점을 나눈다. PDF와 보호 형식도 구별한다. CFB/OLE에서는 FileHeader → DocInfo → 섹션별 BodyText 순으로 접근하며 배포용 ViewText 경로가 다르다. ZIP 시그니처만으로 HWPX 판정을 내리지 않는다.

본문은 레코드 레벨과 컨트롤의 관계를 보존한다. text의 Rust 문자 인덱스와 UTF-16 파일 오프셋을 구별한다. DocumentCore에서 로드 보정과 첫 조판 후 상태를 보존하므로 단순 파싱과 편집기에서 연 결과를 별도 비교한다. src/renderer, paint, render_backend 외에도 emf, wmf, ole_chart, cli, service 등 별도 영역이 있다.

pnpm check:api는 고정 Git 트리를 읽어 artifacts/inventory.json에 Rust와 TS의 파일별 선언, import, 테스트 표식과 CI 구성을 추출한다. mydocs는 제외한다. cfg, 매크로, 동적 호출, 테스트 실행 수와 함수 의미는 정규식으로 확정할 수 없다. 수동 검토 범위는 porting-map의 항목으로 제한된다.

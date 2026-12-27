# 현재 구현을 기준으로 이식

edwardkim/rhwp devel의 고정된 결과물을 출발점으로 사용한다. 기존 turbobit/rhwp는 기여용 Fork로 유지한다. 이전 릴리스나 이미 끝난 PR의 중간 구현을 순서대로 재연하지 않는다. 오래된 PR의 첨부 파일·리뷰 보관본은 수집·갱신 대상에서 제외한다. 재현 차이가 생기면 관련 테스트와 최소한의 수정 근거를 확인한다.

- 입력 계층은 src/parser/{byte_reader,cfb_reader,header,record,doc_info,body_text}.rs의 스트림 경계별 결과로 검증한다.
- HWPX는 src/parser/hwpx/reader.rs의 필수 패키지 항목 확인부터 별도로 이식한다. 두 경로는 src/model에서 합친다.
- 문서 모델 → document_core → renderer → paint 및 render_backend 순으로 공통 경로를 검증한다. serializer는 원본 스트림 보존 여부를 따로 검사한다.
- rhwp-studio/src/core/wasm-bridge.ts와 typescript/rhwp.d.ts의 실제 차이는 compat에서 조정한다. rhwp-shared의 파일 형식 검사와 보안 유틸리티는 재사용 후보로 둔다.

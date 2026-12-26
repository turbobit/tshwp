# 검증

- 제품은 pnpm verify로 검사한다. 비교만 git submodule update --init --depth 1 reference/rhwp 후 pnpm test:parity로 실행한다. 검증 전용 Cargo 프로젝트가 원본 파일을 path로 읽는다. rustfmt는 skip_children=true로 실행해 원본을 보호한다.
- 기준 SHA와 추적 파일 상태 확인 후 같은 바이트를 Rust와 Node에 전송하고 줄별 JSON을 비교한다. EOF는 null, i64는 십진 문자열로 정규화한다. 공개 문서 데이터는 권리·출처와 SHA-256을 확인한 뒤 추가한다.
- 렌더링 단계에서는 같은 폰트·DPI로 전 페이지의 원본·변경 전후·overlay·diff·TSV를 보존한다. 글자·셀·객체 누락이나 쪽수 불일치는 평균과 별개로 판정한다. 한컴 PDF 비교와 원본 동등성은 따로 관리한다.

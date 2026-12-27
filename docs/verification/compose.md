# HWPX 글자 겹침의 빈 요소 확인

2026-12-27, 기준 edwardkim/rhwp 69efa5927189d0601b3902212e0664fe220eaad8. 조회한 devel 5b180ce8d7772227a3bf285ff3c542149c748371과 기준의 src/parser/hwpx/section.rs Git 객체는 686d9e96978c075efd206bd92e56c02b0f6b675b로 같다. 실행은 고정 기준에서만 했다.

## 판정

[OWPML 2024 ParaList 스키마](https://github.com/edwardkim/rhwp/blob/69efa5927189d0601b3902212e0664fe220eaad8/mydocs/manual/OWPML%20SCHEMA/ParaList%20XML%20schema.xml#L535-L589)에서 compose의 sequence 안 charPr는 maxOccurs만 unbounded다. [W3C XML Schema](https://www.w3.org/TR/xmlschema-0/#OccurrenceConstraints)의 minOccurs 기본값 1이 적용된다. charPrCnt 속성 0은 이 제약을 바꾸지 않는다.

해당 요소 선언을 같은 targetNamespace와 elementFormDefault로 독립 스키마에 넣어 lxml 6.0.2로 검사했다. composeText만 둔 자체 닫힘, charPrCnt가 0인 자체 닫힘과 명시적 닫힘 모두 charPr 누락으로 실패했다. charPr 한 개를 둔 대조군은 통과했다. 개별 요소의 결과이며 패키지 전체나 2011 규격에 대한 판정은 아니다.

[XML 빈 요소 표기](https://www.w3.org/TR/xml/#sec-starttags)는 어느 쪽도 내부 콘텐츠가 없다. [원본 파서](https://github.com/edwardkim/rhwp/blob/69efa5927189d0601b3902212e0664fe220eaad8/src/parser/hwpx/section.rs#L1059-L1065)는 시작 이벤트에서만 parse_compose를 호출한다. 자식이 없는 입력을 복구할 때 표기에 따라 데이터 보존 여부가 달라진다. tshwp는 두 표기 모두 composeText를 보존한다.

## 재현

pnpm build:core 후 node scripts/verification/compose.mjs를 실행한다. 2011·2024 네임스페이스별로 같은 겹침 속성을 쓰고 자식과 표기만 바꿨다. 기존 --self-closing-compose 검증도 유지한다. 합성 입력은 완전한 표준 문서로 간주하지 않는다.

- charPr 한 개가 있는 경우 양쪽 모두 한&글과 글자 모양 ID 0을 읽었다.
- 자식 없이 명시적 종료 태그를 쓴 경우 양쪽 모두 한&글을 읽었다.
- 자체 닫힘인 경우 Rust는 겹침 목록이 비었고 TS는 한&글을 보존했다. 6건 중 2건이 달라 명령은 코드 1로 종료한다.

## 실제 입력 범위

기준 Git 트리에서 확장자가 .hwpx인 고유 blob 3,093개를 조사했다. ZIP으로 읽힌 3,083개의 Contents/section숫자.xml 중 compose가 있는 파일은 62개였다. charPr가 있는 요소 196개, 없는 요소 4개였다. ZIP으로 열리지 않은 10개는 판정에서 제외했다.

4개 모두 brief-saved.hwpx에 있는 2011 네임스페이스의 명시적 종료 태그다. [입력 출처 기록](https://github.com/edwardkim/rhwp/blob/69efa5927189d0601b3902212e0664fe220eaad8/mydocs/pr/assets/issue_7633_8334/followup8438/print-sources.md)에 따르면 rhwp 재저장 결과다. 한컴 생성 자체 닫힘 사례는 확인하지 못했다. 2011 규격의 근거 또는 한컴 직접 생성 입력을 확보하면 상호운용성 이슈로 재검토한다.

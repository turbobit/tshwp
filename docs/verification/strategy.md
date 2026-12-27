# 검증

- 제품은 pnpm verify로 검사한다. 비교만 pnpm init:reference 후 pnpm verify:full로 실행한다. 검증 전용 Cargo 프로젝트가 원본 파일을 path로 읽는다. rustfmt는 skip_children=true로 실행해 원본을 보호한다.
- 기준 SHA와 추적 파일 상태 확인 후 같은 바이트를 Rust와 Node에 전송하고 줄별 JSON을 비교한다. EOF는 null, i64는 십진 문자열로 정규화한다. 공개 문서 데이터는 권리·출처와 SHA-256을 확인한 뒤 추가한다.
- 렌더링 단계에서는 같은 폰트·DPI로 전 페이지의 원본·변경 전후·overlay·diff·TSV를 보존한다. 글자·셀·객체 누락이나 쪽수 불일치는 평균과 별개로 판정한다. 한컴 PDF 비교와 원본 동등성은 따로 관리한다.
- pnpm test:text는 Rust 파서와 DocumentCore를 각각 호출한다. 최상위 및 셀 내부 문단의 문자별 모양, 저장 줄, 표 소유자와 유효 여백, 문서별 서식과 글꼴, 용지·단의 좌표를 비교한다. 언어 분류는 서로게이트를 제외한 모든 Unicode 스칼라를 대조한다.
- pnpm test:lines는 동일 입력에서 Rust compose_paragraph와 composeTextLines의 줄별 시작 스칼라, 텍스트, 개행 여부, 높이, 기준선 거리, 줄 간격, 단 시작 및 폭을 비교한다. 저장 줄이 없는 경우 원본의 임시 45자 분할을 포함한다. 폰트 실측이나 페이지 수를 판정하지 않는다.
- 저장 줄 비교는 문단 축·인라인 표 위치·7워드 탭과 각 줄의 글자 모양 및 언어 구간을 포함한다. scripts/verification/measurement.mjs가 원본에서 추출한 함수로 폭·자간(허용 오차 1e-12px), 탭·채움선(정확 일치), 문자 좌표(1e-9px)를 비교한다. 작은 오차는 부동소수점 연산과 JSON 왕복을 위한 허용치다. 스칼라 전수 검사는 금칙 2종과 한글·영문·숫자 경계 4쌍의 자동 간격 발생 여부도 포함한다.

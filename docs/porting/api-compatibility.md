# API 비교

api.json은 src/wasm_api.rs와 하위 모듈의 wasm_bindgen 주석이 붙은 Rust 함수 후보와 typescript/rhwp.d.ts의 선언 후보를 각각 보존한다. 이름 중복과 조건부 빌드, 자동 생성 래퍼를 포함할 수 있어 개수를 확정된 공개 API 분모로 사용하지 않는다.

## HwpDocument 읽기 API

생성자는 Uint8Array를 동기 파싱한다. HWP 5와 HWPX 텍스트 모델을 지원하며 원본 생성자가 수행하는 전체 조판은 미구현이다. 보호 문서와 지원하지 않는 포맷은 열기 오류로 보고한다. 편집·저장 및 전체 호환 래퍼는 아직 제공하지 않는다. 생성자 두 번째 인수 TextPageOptions를 주면 pageCount()와 renderPageSvg(pageNum)를 텍스트 범위에서 지원한다. layout은 stored 또는 reflow이고 faces로 글꼴을 주입한다. 첫 호출에서 동기 조판하고 free()까지 공유한다. 옵션 누락과 미지원 구조는 오류, 0부터 시작하는 페이지 범위를 벗어나면 RangeError다. 전체 개체 조판을 수행하는 원본과 차이가 있다.

| 호출                                            | 반환·범위                                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| isEmptyDocument()                               | 모든 최상위 문단에 텍스트와 구역·단 설정 외의 제어가 없는지 반환한다. 공백도 텍스트다. |
| getSourceFormat()                               | hwp 또는 hwpx                                                                          |
| getSectionCount()                               | 구역 수                                                                                |
| getParagraphCount(section)                      | 구역의 최상위 문단 수                                                                  |
| getParagraphLength(section, paragraph)          | 유니코드 스칼라 수                                                                     |
| getTextRange(section, paragraph, offset, count) | 끝을 넘는 길이는 남은 문자열로 단축한다. 끝에서 시작하면 빈 문자열을 반환한다.         |
| getPageDef(section)                             | 저장 방향의 크기와 여백, landscape와 제본 번호를 담은 JSON 문자열                      |
| getStyleList()                                  | 이름과 다음 스타일, 문단·글자 모양 ID를 담은 JSON 배열 문자열                          |
| free()                                          | 모델 참조를 해제한다. 반복 호출은 안전하며 이후 조회는 오류가 발생한다.                |

모든 인덱스는 0부터 시작한다. 잘못된 인덱스는 RangeError로 보고한다. 음수·소수는 JS에서 명시적으로 거부한다. WASM의 숫자 강제 변환과 해제 후 예외 형식까지 동일한지는 미검증이다. 조회는 모델을 변경하지 않는다. 셀까지 순회하려면 readDocumentText와 paragraphsInOrder를 사용한다.

검증은 scripts/verification/native에서 DocumentCore::from_bytes를 호출한다. 문단 수·길이·문자열·용지 JSON과 인덱스 오류는 native 메서드에 대조한다. 소스 형식·구역 수·스타일은 원본 모델을 wasm_api.rs의 반환 구조에 맞춰 투영한다. WASM 바이너리 호출은 미검증이다.

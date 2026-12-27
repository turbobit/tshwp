# API 비교

api.json은 src/wasm_api.rs와 하위 모듈의 wasm_bindgen 주석이 붙은 Rust 함수 후보와 typescript/rhwp.d.ts의 선언 후보를 각각 보존한다. 이름 중복과 조건부 빌드, 자동 생성 래퍼를 포함할 수 있어 개수를 확정된 공개 API 분모로 사용하지 않는다.

현재 HwpDocument 생성과 renderPageSvg는 미구현이다. 생성자의 입력 수명과 예외, 페이지 인덱스, 편집 부작용, free와 비동기 초기화는 실제 rhwp-studio 브리지 호출 및 배포 선언과 대조해야 한다. 코어가 제공하는 스트림 파서는 내부 이식용 API다.

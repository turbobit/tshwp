# 계층

core의 입력은 Uint8Array다. HWP는 CFB 스트림과 레코드, HWPX는 ZIP과 XML을 통해 공통 모델로 합친다. DocumentCore에서 조회와 변경을 분리하고 조판 결과를 SVG와 Canvas가 공유한다. 폰트 측정은 주입한다. 외부 자원과 문서 스크립트는 기본 차단한다.

compat는 기존 호출을 중개하고 viewer와 editor는 같은 모델과 명령을 사용한다. studio-ui가 이를 조합하고 앱이 platform의 파일·인쇄·클립보드·글꼴·설정 구현을 주입한다. CLI와 worker는 코어를 소비하며 코어는 앱을 참조하지 않는다.

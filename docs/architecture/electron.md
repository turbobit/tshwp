# 데스크톱 결정 보류

웹에서 검증한 Studio와 Worker를 renderer에서 공유한다. Electron은 채택 전 동일 문서로 콜드 스타트, 프로세스별 메모리와 창 반복 종료, IPC 복사, 설치 크기와 유지 비용을 측정한다.
구현 시 공식 보안 가이드를 다시 확인한다. main은 창·파일 권한만 담당한다. sandbox와 contextIsolation을 켜고 nodeIntegration을 끈다. preload에 허용된 동작만 노출하고 IPC 발신자·인수·파일 권한을 검증한다. CSP와 탐색 제한을 적용한다. 저장은 임시 파일 재열기 검증 후 교체한다.

## Windows 실험판

Electron 45.8.2 개발 의존성을 apps/studio-desktop에 격리했다. pnpm install --frozen-lockfile 후 pnpm --filter @tshwp/studio-desktop exec install-electron으로 플랫폼용 바이너리를 준비한다. pnpm dev:desktop은 웹과 main을 빌드한 뒤 실행한다. 패키징은 아직 지원하지 않는다.

[공식 보안 지침](https://www.electronjs.org/docs/latest/tutorial/security)과 [프로토콜 문서](https://www.electronjs.org/docs/latest/api/protocol)를 참고했다. tshwp://studio/에서 Vite의 index.html과 assets 바로 아래 JS와 CSS만 제공한다. sandbox, contextIsolation, CSP와 요청 필터를 적용하고 권한 요청, 외부 탐색, webview, 새 창을 차단한다. preload나 파일 시스템 IPC 없이 웹 입력과 Blob 다운로드를 사용한다. 다운로드 취소를 작성 화면에 전달하지 못한다. 저장 요청 뒤에는 창을 닫기 전에 파일 생성을 확인한다.

pnpm test:electron은 임시 프로필에서 숨긴 창으로 Node 접근 차단, 보안 컨텍스트, 샌드박스, 팝업 및 fetch 거부, Worker로 HWPX 읽기와 생성, 다운로드 완료와 파일 본문 재검사를 수행한다. Windows 단일 실행에서 Playwright 실행부터 작성 버튼까지 437ms, 저장 후 작업 집합은 main 121804, GPU 102788, utility 56212, renderer 108776 KiB였다. 캐시가 있는 개발 환경의 관측값으로 콜드 스타트나 전용 메모리 수치로 사용할 수 없다. macOS, Linux, 파일 연결, 복구 및 설치 크기는 미검증이다.

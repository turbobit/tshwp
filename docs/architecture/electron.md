# 데스크톱 결정 보류

웹에서 검증한 Studio와 Worker를 renderer에서 공유한다. Electron은 채택 전 동일 문서로 콜드 스타트, 프로세스별 메모리와 창 반복 종료, IPC 복사, 설치 크기와 유지 비용을 측정한다.
구현 시 공식 보안 가이드를 다시 확인한다. main은 창·파일 권한만 담당한다. sandbox와 contextIsolation을 켜고 nodeIntegration을 끈다. preload에 허용된 동작만 노출하고 IPC 발신자·인수·파일 권한을 검증한다. CSP와 탐색 제한을 적용한다. 저장은 임시 파일 재열기 검증 후 교체한다.

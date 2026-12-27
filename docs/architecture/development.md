# 개발 환경

Windows, macOS, Linux 모두 저장소 루트에서 같은 pnpm 명령을 사용한다. pnpm 12.18.0, Node.js 22.23 이상 또는 24 LTS를 사용한다. pnpm install --frozen-lockfile 후 pnpm verify를 실행한다. OS별 node_modules, dist, Cargo target을 다른 장비에 복사하지 않는다.

원본 비교는 Rust 1.94와 Git이 추가로 필요하다. pnpm init:reference로 고정 SHA의 소스와 템플릿을 받는다. 처음에는 부분 복제와 sparse checkout으로 과거 PR 자료를 제외한다. 이미 초기화한 참조는 SHA와 상태만 검사하고 바꾸지 않는다. 대용량 저장소이므로 Windows에서는 짧은 루트 경로를 권장한다. 긴 경로 오류에는 해당 명령에만 git -c core.longpaths=true 옵션을 적용한다. pnpm test:parity로 원본을 대조한다. 원본 업데이트를 위한 --remote 옵션은 사용하지 않는다.

경로는 저장소 상대 경로와 /로 기록한다. UTF-8과 LF, 정확한 대소문자를 유지한다. 작업 자동화는 Node ESM으로 작성하고 쉘별 glob, 환경 변수 문법과 플랫폼별 실행 파일 이름 가정을 피한다. 시각 비교에는 OS와 실제 글꼴 정보를 함께 남긴다.

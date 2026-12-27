# 재개 순서

1. git status, git log, git submodule status를 확인한다. pnpm check:upstream, pnpm porting:status, pnpm verify:full로 기록을 대조한다.
2. src/parser/cfb_reader.rs의 raw DEFLATE와 zlib 재시도, 빈 스트림과 손상 입력, 출력 크기 정책을 확인한다. 브라우저와 Node에서 공유할 압축 해제 경로를 만들고 기존 17개 기준 해시 및 손상·대용량 입력으로 검증한다. 유효 레코드 개수에 상한을 두지 않는다.
3. 본문 섹션 열거와 PARA_HEADER·PARA_TEXT, 컨트롤과 UTF-16 위치 대응을 이식한다. HWPX는 ZIP의 필수 엔트리와 네임스페이스 처리부터 같은 모델로 연결한다.
4. 텍스트·스타일·객체 구조를 먼저 비교한 뒤 글꼴 측정과 페이지 분할, SVG·Canvas, 웹 뷰어 순서로 진행한다. 과거 PR 재연은 하지 않는다.

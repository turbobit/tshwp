# 측정 기록

Windows Node v22.23.4, pnpm benchmark. 64 KiB 배열을 20회 예열 후 1,000회 LE u32로 순회. 최초 단일 실행 65,536,000 바이트 175.775 ms, 프로세스 최대 RSS 53,728 KiB. 문서 로드나 누수 측정은 미실시. 최적화 전후 비교값이 아니다.

- 1,000,001개 빈 페이로드(tag 16) 4,000,004바이트. 이전 기본값은 346.75 ms, 341,472 KiB에서 실패. 제한 제거 후 별도 Node 프로세스에서 node scripts/verification/records-benchmark.mjs array 596.42 ms / 378,328 KiB, iterator 124.06 ms / 58,816 KiB. 두 경로 모두 전량 처리. 단일 실행이며 최대 RSS는 프로세스 전체 기준이다.
- CFB 17개 템플릿을 메모리에 미리 읽고 각 100회 생성 후 FileHeader, DocInfo, BodyText/Section0을 복사했다. 1,700회에 76.52 ms, 3,019,700바이트, 프로세스 최대 RSS 57,300 KiB. 단일 실행이며 압축 해제는 제외했다.
- readHwpText 메모리 입력 17개 10회 순회. Windows Node 22.23.4에서 170회 167.32 ms, 최대 RSS 69,496 KiB. 조판·이미지 디코딩 제외.
- readDocumentText로 HWPX 입력 6개를 메모리에서 10회씩 읽었다. 60회 274.20 ms, 최대 RSS 77,828 KiB. 텍스트 투영만 측정했다.
- Windows Node 22.23.4 --expose-gc로 nested-merged-clean.hwpx를 5회 예열 후 메모리에서 30회 읽었다. 1,274.32 ms, 프로세스 최대 RSS 141,028 KiB, 강제 GC 직후 힙 사용량은 전후 5,801,000 → 5,926,024바이트였다. 단일 측정으로 장기 누수 여부는 판단하지 않는다.
- Windows Node 22.23.4에서 65,535행 × 65,535열 합성 표(병합 셀 1개)의 TableGrid 생성과 끝 좌표 조회 10,000회에 9.06 ms, 최대 RSS 58,184 KiB. 전체 좌표 순회나 복합 표 성능을 측정한 값은 아니다.
- pnpm test:text 후 pnpm benchmark:open으로 입력 해시를 검사한다. Windows Node 22.23.4에서 33개 입력을 메모리에 올리고 두 번씩 예열했다. HwpDocument 열기·구역별 문단 수 확인·free를 132회씩 다섯 묶음으로 측정했다. 660회 합계 2,653.62 ms, 최대 RSS 141,780 KiB. 강제 GC 후 ArrayBuffer는 매번 3,797,933바이트, JS 힙은 7,360,816 → 7,775,000바이트, RSS는 92,192,768 → 131,072,000바이트였다. 메모리 증가 원인과 장기 누수는 단일 실행으로 판정하지 않는다. 브라우저 DOM·조판·이미지는 측정에서 제외했다.
- Windows Node 22.23.4에서 nested-merged-clean.hwpx를 한 번 읽고 paragraphsInOrder로 얻은 942문단을 composeTextLines로 조합했다. 10회 예열 후 100회 총 300,600줄, 362.20 ms, 최대 RSS 79,780 KiB. 파일 해제·파싱과 글꼴 실측은 경과 시간에서 제외했다.
- pnpm benchmark:lines는 고정 입력 36개를 미리 파싱하고 전체 하위 문단까지 순회한다. Windows Node 22.23.4에서 1,645문단을 10회 예열 후 100회 조합했다. 380,500줄 1,250,900구간에 1,509.75 ms, 강제 GC 뒤 힙 12,831,224 → 12,963,808바이트, 최대 RSS 106,500 KiB였다. 표 밖의 하위 문단도 포함하므로 Rust 줄 비교 대상과 다르다.
- paragraphGaps에 가A1나 25,000회 반복, 빈 오프셋·글자 모양, 16px, 영문·숫자 자동 간격을 적용했다. Windows Node 22.23.4에서 예열 5회 후 30회, 문자 배열 생성 방식 712.92 ms / 최대 RSS 133,412 KiB, 문자열 순회 방식 346.74 ms / 118,512 KiB. 한 번씩 측정한 합성 입력으로 실제 문서 전체 성능을 추론하지 않는다.
- pnpm benchmark:reading은 같은 방식으로 readingProjection의 UTF-16 길이와 구간 수를 합산한다. Windows Node 22.23.4에서 38개 입력 1,753문단을 100번 처리한 11,383,400 코드 단위, 1,111,300구간에 1,404.70 ms, GC 후 힙 13,135,920 → 13,206,408바이트, 최대 RSS 103,372 KiB였다. 브라우저 화면 갱신 시간은 포함하지 않는다.
- Windows Node 22.23.4에서 measurementParams의 hangul2024 위첨자, 15px, 글꼴 공백 0.32em, 공백 상속을 교대로 켜고 끄며 100만 회 호출했다. 공백 크기 누적 12,299,999.9999, 17.02 ms, 최고 RSS 59,592 KiB. 글꼴 프로그램 조회와 조판이 제외된 단일 합성 측정이다.
- Windows Node 22, 원본 NotoSansKR-Regular.ttf를 한 번 읽고 U+AC00부터 현대 한글 11,172개를 순환하며 glyph를 100만 회 조회했다. 59.16 ms, 프로세스 최대 RSS 61,996 KiB. 정적 cmap과 hmtx만 사용했다.
- Windows Node 22에서 NotoSansKR-Regular 16px로 A1가나와 공백을 20번 반복한 100글자 줄을 1만 번 배치했다. 134.72 ms, 최고 RSS 65,556 KiB. 저장 줄 해석이나 출력은 제외했다.
- Windows Node 22에서 tests/fixtures/text-pages.mjs를 미리 파싱하고 원본 Noto Sans KR 글꼴을 주입했다. 1,000회 본문 배치 및 SVG 2,000쪽 생성은 91.01 ms, 최고 RSS 68,216 KiB. 합성 문서는 2쪽 13개 보이는 문자만 포함한다.

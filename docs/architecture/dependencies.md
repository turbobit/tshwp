# 현재 의존 관계

- 제품 코어는 ES2022와 fflate의 브라우저용 DEFLATE 구현을 사용한다. ByteReader → 헤더·레코드·CFB가 공통 읽기 구현을 공유한다. CFB가 반납한 바이트는 원본을 붙잡지 않는다.
- Node의 테스트 러너와 개발 전용 Biome, tsc, yaml은 빌드 결과물 밖에서 실행한다.
- scripts/verification/oracle은 원본 파일을 직접 컴파일한다. native는 rhwp crate와 해당 경로 의존성을 검증 전용으로 사용한다.
- HWPX XML은 saxes, HWP 저장 줄 표지는 @noble/hashes로 확인한다. 두 입력은 model/section.ts의 문단과 표를 공유하며 셀의 문단은 children의 같은 객체를 참조한다. 조회와 편집 명령이 렌더링 출력에 의존하지 않도록 한다.

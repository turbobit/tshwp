# 현재 의존 관계

- 제품 코어는 ES2022와 fflate의 브라우저용 DEFLATE 구현을 사용한다. ByteReader → 헤더·레코드·CFB가 공통 읽기 구현을 공유한다. CFB가 반납한 바이트는 원본을 붙잡지 않는다.
- Node의 테스트 러너와 개발 전용 Biome, tsc, yaml은 빌드 결과물 밖에서 실행한다.
- scripts/verification/oracle은 원본 파일을 직접 컴파일한다. native는 rhwp crate와 해당 경로 의존성을 검증 전용으로 사용한다.
- 향후 모델을 중심으로 HWP와 HWPX를 통합한다. 조회와 편집 명령이 렌더링 출력에 의존하지 않도록 한다.

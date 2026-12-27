# 출처

[edwardkim/rhwp](https://github.com/edwardkim/rhwp)에서 이식한 코드에는 원본 [MIT 라이선스](LICENSE)와 Edward Kim의 저작권 고지를 유지한다. 서브모듈의 샘플, 아이콘, 글꼴 등은 개별 권리 확인 전 재배포하지 않는다.

코어는 DEFLATE에 fflate 0.8.4의 동기 브라우저 모듈을 사용한다. [MIT 고지](packages/core/FFLATE-LICENSE.txt). 개발 도구 TypeScript, Biome, yaml과 비교용 Rust 도구는 코어 배포 대상에서 제외한다.
HWPX XML은 saxes 6.0.0([ISC](packages/core/SAXES-LICENSE.txt))과 xmlchars([MIT](packages/core/XMLCHARS-LICENSE.txt))로 읽는다. TypeScript 7의 제네릭 제약 및 exactOptionalPropertyTypes 호환을 위해 saxes의 선언 파일만 pnpm patch로 보정했다.
rhwp 줄 표지를 확인할 때 @noble/hashes 2.5.1의 동기 SHA-256을 사용한다. [MIT 고지](packages/core/NOBLE-HASHES-LICENSE.txt).

- [Electron 45.8.2](https://github.com/electron/electron/blob/v45.8.2/LICENSE) (MIT). 개발용 런타임. 재배포 전에 Chromium 및 번들 구성요소의 고지와 라이선스 파일을 포함해야 한다.

- [Acorn 8.19.2](https://github.com/acornjs/acorn) (MIT). 빌드한 코어의 JavaScript 구문 검사에만 사용한다.

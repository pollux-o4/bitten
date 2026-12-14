# 움직임 줄이기(reduced motion) 미지원

- ID: `ADR-0027` · 상태: current · 범위: 디자인 시스템·프론트엔드 모션 · 대체: 없음 · 계약: `UI-006`

## 맥락

- OS의 `prefers-reduced-motion` 설정에 맞춰 애니메이션과 전환을 끄거나 줄이는 분기가 CSS, TS/Vue, 테스트, 문서에 흩어져 있었다.

## 결정

- bitten은 OS의 "움직임 줄이기" 설정 사용자를 지원 대상으로 두지 않는다(제품 판단).
- 모든 사용자에게 동일한 전체 움직임(full motion)을 제공한다.

## 결과

- 코드베이스(CSS `@media (prefers-reduced-motion: ...)`, TS/Vue `matchMedia` 및 관련 분기·prop·헬퍼, e2e 에뮬레이션·단위 테스트)에 움직임 줄이기 분기를 두지 않는다.
- 모든 모션 경로가 단일 경로로 단순화된다.

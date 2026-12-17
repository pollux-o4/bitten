# UI-013 · 보조 기술 분기 없음

- 상태: active · 근거: `ADR-0035`(화면 낭독기) · `ADR-0027`(움직임 줄이기)

## 계약

1. 화면에 보이지 않는 낭독 전용 칸을 두지 않는다(`clip-path: inset(50%)`, `sr`·`sr-only`·`b-sr` 클래스).
2. 라이브 영역을 두지 않는다(`aria-live`, `role="status"`, `role="alert"`). 알림은 보이는 글자로만 전한다.
3. 움직임 줄이기 분기를 두지 않는다(`prefers-reduced-motion`, CSS·TS·테스트 모두).
4. 유지 대상: 시맨틱 요소, 아이콘 조작 칸 이름(`aria-label`), 키보드 조작·포커스 표시.
5. e2e는 알림을 역할(`getByRole('status'|'alert')`)로 찾지 않는다.

## 검증

- 정적 검사 `assistive`(`scripts/quality/rules/assistive.ts`): `srOnly`·`liveRegion`·`reducedMotion`·`e2eLiveRole` 모두 0. 범위는 `apps/web/src`·`apps/web/e2e`·`packages/ui/src`.

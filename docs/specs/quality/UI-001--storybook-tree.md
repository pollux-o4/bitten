# UI-001 · Storybook 사이드바 탐색 구조

- 범위: `packages/ui`의 모든 `*.stories.ts`. 선택 이유는 `ADR-0002`.
- 사전 조건: 스토리 파일은 `meta.title`을 문자열 리터럴로 적는다.
- 사후 조건(계약)
  - 최상위는 독자별 입구 3개다: `App`(검수자 · 조립된 화면의 사용자 상황), `Components`(개발자 · 부품 이름과 상태), `Foundations`(토큰).
  - 트리의 어느 단계든 자식(그룹·스토리)은 5개 이하다. 넘치면 개수를 늘리지 않고 하위 관심사 폴더로 쪼갠다.
  - 파일 폴더가 사이드바 경로 접두를 정한다: `app/` → `App/`, `foundations/` → `Foundations/`, `control|structure|surface/` → `Components/<레이어>/`.
  - `App` 스토리는 `tags: ['review']`와 `parameters.spec`(실재하는 명세 ID)을 갖고, 스토리 이름은 사용자 상황(예: 생성 중, 엔진 오류, 좁은 화면 375)이다.
  - `App` 밖 스토리는 `review` 태그와 명세 ID를 갖지 않는다.
- 화면 지도: `pnpm screens`가 있음(App 스토리)·추가 예정(명세 `검수:` 줄에만 있음)·개정 예정(남은 마일스톤이 가리키는 명세의 화면)을 계산한다. 화면 목록을 문서에 손으로 적지 않는다.
- 측정: Vitest 정적 검사(스토리 파일 파싱, 빌드·브라우저 불필요). 부하·환경 조건 없음.
- 실패 복구: 실패 메시지가 넘친 경로와 자식 목록, 또는 어긋난 파일을 보여 준다. 그 단계를 하위 폴더로 나누거나 파일을 맞는 폴더로 옮긴다.
- 검증 테스트: `ui_001_*` (`packages/ui/src/storybook-tree.test.ts`, 화면 지도 `scripts/quality/screens.test.ts`).

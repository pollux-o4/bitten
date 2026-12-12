# m1 · Storybook 독자별 입구와 폭 제한

- 목표: `goal-design-system` · 선행: `goal-foundation/m1`
- 검사: ui_001

## 범위

- 스토리를 `App`·`Components`·`Foundations`로 재배치, 폴더 ↔ 경로 일치, 단계별 5개 상한 (`UI-001`, `ADR-0002`)

## 완료 조건

- `pnpm vitest run packages/ui/src/storybook-tree.test.ts` 통과(`ui_001_*` 4개)
- 임의 그룹에 6번째 스토리를 넣으면 `ui_001_fan_out`이 실패

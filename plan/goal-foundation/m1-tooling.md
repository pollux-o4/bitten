# m1 · 모노레포·검사 도구 뼈대

- 목표: `goal-foundation` · 상태: done · 선행: 없음

## 범위

- mise(node·pnpm 고정, 작업 정의) · pnpm 워크스페이스(`apps/{web,host}`, `packages/{domain,comfy,contracts,ui}`)
- Biome · TypeScript strict · knip · dependency-cruiser(AGENTS.md 의존 방향) · Vitest · Playwright(데스크톱·모바일) · Storybook

## 완료 조건

- `mise install && pnpm install` 성공
- `mise run check` 통과(빈 패키지 기준)
- `domain → comfy` 역방향 import를 넣으면 depcruise가 실패

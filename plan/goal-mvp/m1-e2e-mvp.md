# goal-mvp · m1 E2E MVP

- 검사: JOB-001, GEN-001, SIZE-001, GAL-001, HOST-001
- 목표: 폰·데스크톱에서 프롬프트 → 실제 ComfyUI 생성 → 갤러리 확인까지 한 흐름.
- 완료 조건
  - `mise run check` 통과(JOB-001, GEN-001, SIZE-001, GAL-001, HOST-001 테스트 포함).
  - `pnpm e2e` 데스크톱·모바일 통과(가짜 엔진).
  - `BITTEN_GPU=1 pnpm vitest run gpu` 로 비율별 1MP 실제 생성 통과.
- 담당: 백엔드(domain·comfy·host) TDD = Gemini 4 Hydrogen(low) 위임, 프런트(web·ui) CDD = 메인.

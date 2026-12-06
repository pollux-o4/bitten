# m1 · ComfyUI sidecar + 원본 에디터 임베드

- 목표: `goal-comfy-shell` · 상태: todo · 선행: `goal-foundation/m1` · 근거: `ADR-0001`

## 범위

- host가 ComfyUI를 sidecar로 실행·종료·상태 감시(BYO 주소도 같은 ComfyPort)
- 원본 프론트엔드를 수정 없이 `/workflow` 경로로 제공, web 셸 탭에서 표시
- 확장 API로 bitten 브리지 확장 1개(워크플로 JSON ↔ 셸 공유)

## 완료 조건

- 가짜 ComfyPort로 Vitest 통과, 실제 ComfyUI로 수동 스모크(승인 후 GPU 실행)
- Playwright: 셸에서 워크플로 탭을 열면 노드 캔버스가 렌더됨

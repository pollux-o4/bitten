# MEMORY

에이전트 세션 간 작업 기억. 확정된 결정은 ADR, 계약은 명세, 계획은 `plan/`이 원본이며 여기에는 링크(ID)와 아직 문서화되지 않은 맥락만 둔다. 항목은 짧게, 낡으면 지운다.

## Now

- 완료: `goal-mvp/m1-e2e-mvp` (dev 브랜치, main 미병합)
- 다음 후보: 실시간 진행률(ComfyUI websocket), 작업 영속화(SQLite), 엔진 분산(장 단위), `goal-remote-access/m1-tailscale`

## Decisions (pointer)

- `ADR-0001` ComfyUI 원형 유지 + bitten 셸 확장
- 데스크톱 껍데기(Tauri 후보)는 후속 목표로 미룸 (2026-12-06)
- 원격 접속은 Tailscale tailnet 한정

## Open Questions

- ComfyUI(GPL-3.0) 임베드 유료 배포의 라이선스 경계 — 법률 검토 필요
- MVP에 영상 생성 포함 여부

## Learnings

- Node 직접 실행(host)은 `.ts` 확장자 import 필수 → Biome `useImportExtensions`로 강제.
- 엔진: AMD 18188(샘플링 주력)·NVIDIA 18190. Z-Image Turbo 1MP 1장 ≈ 5s(웜), 첫 로드 ≈ 20s.
- dev 서버(5310)가 떠 있으면 `pnpm e2e`의 vite가 명령 잠금으로 실패한다. 먼저 끈다.

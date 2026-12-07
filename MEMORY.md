# MEMORY

에이전트 세션 간 작업 기억. 확정된 결정은 ADR, 계약은 명세, 계획은 `plan/`이 원본이며 여기에는 링크(ID)와 아직 문서화되지 않은 맥락만 둔다. 항목은 짧게, 낡으면 지운다.

## Now

- 완료(미커밋, `feat/workflow-canvas`): `CFG-001` 기기 중립, `HOST-004` 첫 연결·등록 확인(주소 정책·연결 확인), `HOST-003` 엔진 보고 폴더, `goal-mcp/m1`(`ADR-0006`)
- 다음: 프런트 `goal-onboarding/m4-first-connection-ui` → `ADR-0005` 승인 뒤 `m1`
- 주의: GPU 테스트는 매번 새 시드(같은 그래프는 ComfyUI 캐시로 진행 이벤트가 없다). `node:sqlite`는 Node 24에서 ExperimentalWarning을 낸다.

## Decisions (pointer)

- `ADR-0001` ComfyUI 원형 유지 + bitten 셸 확장
- 설치형 앱(Tauri 후보)·MCP를 제품 범위에 넣음 → `PRD` (2026-12-07)
- 원격 접속은 Tailscale tailnet 한정
- MCP는 host 안 `/mcp`, 원격은 토큰 → `ADR-0006`
- 공식 템플릿 시작 + 동의 설치 → `ADR-0005`(proposed, 승인 대기)

## Open Questions

- ComfyUI(GPL-3.0) 임베드 유료 배포의 라이선스 경계 — 법률 검토 필요
- MVP에 영상 생성 포함 여부

## Learnings

- Node 직접 실행(host)은 `.ts` 확장자 import 필수 → Biome `useImportExtensions`로 강제.
- 엔진: AMD 18188(샘플링 주력)·NVIDIA 18190. Z-Image Turbo 1MP 1장 ≈ 5s(웜), 첫 로드 ≈ 20s.
- dev 서버(5310)가 떠 있으면 `pnpm e2e`의 vite가 명령 잠금으로 실패한다. 먼저 끈다.

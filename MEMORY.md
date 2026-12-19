# MEMORY

에이전트 세션 간 작업 기억. 확정된 결정은 ADR, 계약은 명세, 계획은 `plan/`이 원본이며 여기에는 링크(ID)와 아직 문서화되지 않은 맥락만. 항목은 짧게, 낡으면 삭제.

## Now

- 방장마다 방, 협업은 방 연결, 화면은 하나, Colab은 GPU 제공자(일꾼) → `ADR-0041` 구현 완료(`SHARE-018`·`HOST-006`~`008`). 실제 방 연결 현장 시험(2026-12-19, Colab L4 방 ↔ 이 PC 방, 제품 중계 경유): 위임 생성·결과 회수·중계 구간 평문 0 확인, Colab 일꾼 conditioning + 이 PC diffusion 생성 확인.
- 중계: 개발자 운영 제품 중계 단일(`wss://bitten-relay.orix2654.workers.dev`, Cloudflare), 종단간 암호화 → `ADR-0039` · `RELAY-001`. `RELAY_ROOM_TOKENS` 폐지(PC 첫 기동 시 `relay-token` 자체 생성, 중계는 형식만 검사). `BITTEN_RELAY_URL` 미설정 시 제품 중계 사용(`off`·`BITTEN_FAKE=1` 시 끔), 호스터 별도 설치·등록 없음. Cloud Run 중계 삭제.
- 미배포: 발급 서버 토스 결제·대기자 명단(`ISS-001`) — 토스 키·`BITTEN_PRICE_KRW`가 선행 조건.
- 주의: GPU 테스트는 매번 새 시드(같은 그래프는 ComfyUI 캐시로 진행 이벤트 없음). `node:sqlite`는 Node 24에서 ExperimentalWarning 출력.

## Decisions (pointer)

- `ADR-0001` ComfyUI 원형 유지 + bitten 셸 확장
- 설치형 앱(Tauri 후보)·MCP를 제품 범위에 넣음 → `PRD` (2026-12-07)
- 함께 쓰기: 방 연결·화면 하나 → `ADR-0041`(`ADR-0024` 대체)
- 원격 접속: Tailscale tailnet 또는 종단간 암호화 중계 → `ADR-0039`
- MCP는 host 안 `/mcp`, 원격은 토큰 → `ADR-0006`
- 공식 템플릿 시작 + 동의 설치 → `ADR-0005`(proposed, 승인 대기)
- 하이브리드 RESTful 라우팅(Path=리소스, Query=뷰 상태, Fragment=민감 토큰) → `ADR-0037` · `NAV-001`

## Open Questions

- MVP에 영상 생성 포함 여부

## Learnings

- Node 직접 실행(host)은 `.ts` 확장자 import 필수 → Biome `useImportExtensions`로 강제.
- 엔진: AMD 18188(샘플링 주력)·NVIDIA 18190. Z-Image Turbo 1MP 1장 ≈ 5s(웜), 첫 로드 ≈ 20s.
- dev 서버(5310)가 떠 있으면 `pnpm e2e`의 vite가 명령 잠금으로 실패. 먼저 종료.

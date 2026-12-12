# C2 · 컨테이너

- 상위: `C1` · 하위: `C3`(관심사별)

```mermaid
flowchart LR
  web[apps/web<br/>Vue PWA]
  host[apps/host<br/>Node 로컬 데몬<br/>127.0.0.1]
  db[(data/<br/>SQLite + 이미지 파일)]
  comfy[ComfyUI 엔진들]
  agent[MCP·CLI]
  web -->|/api/* · /api/events SSE| host
  agent -->|POST /mcp · CLI| host
  host --> db
  host -->|ComfyPort| comfy
  web -.->|편집기 임베드| comfy
```

| 컨테이너                  | 책임                                                   | 경계 규칙                                    |
| ------------------------- | ------------------------------------------------------ | -------------------------------------------- |
| `apps/web`                | 화면(홈·갤러리·커스텀·설정), 상태는 host에서 받는다    | `contracts`만 의존                           |
| `apps/host`               | 엔진 연결·작업·워크플로·저장소·MCP, 유일한 엔진 호출자 | loopback 바인딩, 원격은 `tailscale serve`    |
| `apps/guest-node`         | 게스트 tailnet 노드, 참여자 경로만 host로 중계(Go)     | `443`만, 판정 정본은 host(`SHARE-002`)       |
| `packages/contracts`      | web↔host DTO(valibot)와 엔드포인트 표                  | 런타임 스키마가 타입 원본                    |
| `packages/domain`         | 작업 상태·배정·포트(`ComfyPort`) 정의                  | 외부 패키지 import 금지                      |
| `packages/comfy`          | `ComfyPort` 구현(HTTP 어댑터·GPU 없는 가짜)            | 엔진 응답은 신뢰하지 않는다(`HOST-003`)      |
| `packages/ui`             | 디자인 시스템 컴포넌트·토큰                            | 규칙 원본: Storybook `Foundations/DESIGN.md` |
| `vendor/comfyui-frontend` | ComfyUI 편집기 원본                                    | 수정 금지, 확장은 공식 API                   |

- 의존 방향: `web → contracts ← host → domain ← comfy` (dependency-cruiser로 강제).

## 도구(버전 정본: `mise.toml`·`package.json`·`go.mod`·`Cargo.toml`)

| 관심사      | 도구                                                            | 목적                               | 설정                                                    |
| ----------- | --------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------- |
| 런타임·실행 | mise · pnpm 워크스페이스                                        | 도구 버전 고정·작업 진입점         | `mise.toml` · `package.json`                            |
| 언어        | TypeScript(Vue·Node) · Rust(Tauri) · Go                         | 화면·host · 데스크톱 · 게스트 노드 | 각 패키지                                               |
| 정적 검사   | Biome · tsc · golangci-lint                                     | 린트·포맷·타입·인지 복잡도         | `biome.json` · `.golangci.yml`                          |
| 구조        | dependency-cruiser · knip · jscpd                               | 의존 경계 · 미사용 · 복붙 래칫     | `.dependency-cruiser.cjs` · `knip.json` · `.jscpd.json` |
| 테스트      | Vitest(+cucumber) · Playwright · cargo test · go test · Stryker | 단위·Gherkin · e2e · 변이          | `vitest.config.ts` · `playwright.config.ts`             |
| 커밋 전     | lefthook · gitleaks · typos                                     | 빠른 검사·비밀값·오타              | `lefthook.yml`                                          |

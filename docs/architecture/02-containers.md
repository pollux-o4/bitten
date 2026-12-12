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

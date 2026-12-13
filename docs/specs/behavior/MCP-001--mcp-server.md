# MCP-001 · MCP 서버

화면·CLI와 같은 host API를 에이전트가 쓰게 한다(`PRD` 확장은 MCP까지). 형식은 Lumen `AUTO-004`를 따른다.

## 위치와 경계

- host 안 `POST /mcp`(Streamable HTTP, 상태 없음, JSON 응답). 별도 프로세스를 두지 않는다.
- 도구는 host HTTP 라우트를 그대로 부른다. GET 쿼리 인자는 도구마다 정한 이름·형식(string·integer)만 받아 URL 쿼리로 넘긴다. 검증·오류는 라우트가 판정하고, 4xx·5xx는 `isError: true` 결과로 돌려주고 `structuredContent`는 `{status, error}`다(본문이 없으면 `error`는 `HTTP <상태>`).
- 인자는 `inputSchema`대로 검사한다: 모르는 인자, 객체가 아닌 `body`는 `-32602`이고 host를 부르지 않는다.
- 인증: `BITTEN_MCP_TOKEN`이 있으면 `Authorization: Bearer <token>` 필수(불일치 401, 상수 시간 비교). 없으면 프록시를 거치지 않은 loopback 연결만(Host가 loopback 이름, `X-Forwarded-*`·`Forwarded`·`Tailscale-*` 없음). 그 외 403 — `tailscale serve`로 열 때는 토큰이 필요하다. `Origin`이 있으면 403.
- JSON-RPC 메서드: `initialize`, `notifications/initialized`(202·빈 본문), `ping`, `tools/list`, `tools/call`. 그 밖은 `-32601`. `id` 없는 메시지는 알림(202·응답 없음), 파싱 실패는 400·`-32700`, 413은 그대로. `initialize`의 미지원 버전은 최신 지원 버전으로 답하고, `MCP-Protocol-Version` 헤더가 미지원이면 400, `Accept`가 JSON을 받지 않으면 406.

## 도구 (host API 1:1)

| 도구               | HTTP                                       | 힌트                    |
| ------------------ | ------------------------------------------ | ----------------------- |
| `health_get`       | `GET /api/health`                          | readOnly                |
| `engines_list`     | `GET /api/engines`                         | readOnly                |
| `engines_discover` | `GET /api/engines/candidates`                | readOnly                |
| `engines_add`      | `POST /api/engines`                        | 비멱등                  |
| `engines_remove`   | `DELETE /api/engines/{id}`                 | destructive             |
| `workflows_list`   | `GET /api/workflows`                       | readOnly                |
| `workflows_get`    | `GET /api/workflows/{id}`                  | readOnly                |
| `workflows_run`    | `POST /api/workflows/{id}/runs`             | 비멱등                  |
| `customs_list`     | `GET /api/customs`                         | readOnly                |
| `customs_create`   | `POST /api/customs`                        | 비멱등                  |
| `customs_update`   | `PATCH /api/customs/{id}`                  | idempotent              |
| `customs_run`      | `POST /api/customs/{id}/runs`               | 비멱등                  |
| `customs_delete`   | `DELETE /api/customs/{id}`                 | destructive             |
| `jobs_list`        | `GET /api/jobs`                            | readOnly                |
| `jobs_cancel`      | `POST /api/jobs/{id}/cancellations`               | idempotent, destructive |
| `assets_list`      | `GET /api/assets`                          | readOnly                |
| `storage_get`      | `GET /api/storage`                         | readOnly                |
| `model_kinds_list` | `GET /api/model-kinds`                     | readOnly                |
| `model_files_list` | `GET /api/model-files?kind&q&offset&limit` | readOnly                |

- 응답은 JSON만 담는다. 이미지 바이트·base64를 넣지 않고 자산은 id와 URL로 준다.
- 경로 인자(`id`)는 통째로 URL 인코딩한다(워크플로 id는 `/`를 담는다). 빈 조각·`.`·`..`·`\`가 있으면 `-32602`.
- host 전체: `Host`가 loopback·tailnet(`100.64.0.0/10`, `*.ts.net`) 이름이 아니면 421(DNS 리바인딩). 워크플로 id `<엔진>:<경로>`는 `:` 뒤 경로 조각으로 검사한다.
- host의 `/api/*` 쓰기 요청도 허용 목록 밖 `Origin`이면 403(CSRF).

## 검증

- `mcp_001_*`(Vitest): initialize·tools/list·tools/call 왕복, 오류 → isError, 토큰·loopback 규칙, 경로 인자 거부, 도구 목록이 표와 같다.

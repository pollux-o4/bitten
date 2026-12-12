# C3 · host 컴포넌트

- 상위: `C2`(`apps/host`) · 계약: `HOST-` `MCP-` `JOB-` `WF-` `CUS-` · 코드: `apps/host/src`

```mermaid
flowchart TB
  subgraph gate[HTTP 경계 · app.ts · http/]
    guard[Host·Origin·CSRF 검사]
    routes[라우트 표 · routes/]
    mcp[MCP 핸들러 · mcp/]
  end
  engines[엔진 등록<br/>engine-url.ts · discover.ts · config.ts]
  jobs[작업 · jobs/]
  wf[워크플로·커스텀 · workflows.ts]
  storage[저장소 현황 · storage.ts]
  share[함께 쓰기 정책 · share.ts]
  store[(store.ts<br/>SQLite·파일)]
  port[[ComfyPort]]
  guard --> routes
  routes --> share
  guard --> mcp
  mcp -->|자기 자신 HTTP 호출| routes
  routes --> engines & jobs & wf & storage
  jobs & wf --> store
  engines --> store
  jobs & wf & storage & engines --> port
```

| 컴포넌트  | 하는 일                                                                      | 계약                  |
| --------- | ---------------------------------------------------------------------------- | --------------------- |
| HTTP 경계 | Host(DNS 리바인딩)·Origin(CSRF) 검사, 라우트 매칭, valibot 입력 검증         | `MCP-001`, `HOST-004` |
| MCP       | JSON-RPC, 도구 = 라우트 1:1, 토큰·loopback 신뢰                              | `MCP-001`, `ADR-0006` |
| 엔진 등록 | 고정(환경변수)·저장된 엔진 구성, 기본 포트 찾기, 주소 정책·연결 확인 뒤 저장 | `HOST-001` `HOST-004` |
| 작업      | 제출·배정·폴링(`tick`)·취소·에셋 생성                                        | `JOB-` `HOST-002`     |
| 워크플로  | 엔진 `workflows/` 조회·가져오기·실행, 커스텀                                 | `WF-002` `CUS-001`    |
| 함께 쓰기 | 참여자 판정(초대·세션·허용 목록·한도)을 한 곳에서                            | `SHARE-001`           |
| 저장소    | 엔진이 보고한 모델 폴더(상한·절대 경로)로 디스크·모델 크기                   | `HOST-003`            |

- C4(코드)는 그리지 않는다: 각 컴포넌트 칸의 파일 경로가 진입점(Simon Brown, 선택 사항).
- 진입: `main.ts`(조립·폴링 루프), `cli.ts`(에이전트 CLI, 같은 host API).

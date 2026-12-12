# m1 · host MCP 서버

- 목표: `goal-mcp` · 계약: `MCP-001` · 결정: `ADR-0006`
- 검사: mcp_001

## 범위

- `POST /mcp`(상태 없음, JSON), 도구 17개 = host 라우트 1:1, 토큰·loopback 신뢰, 브라우저 거부
- 프로토콜: 알림 202, 파싱 오류 `-32700`, 버전 헤더·`Accept` 검사, 인자 스키마 검사, 오류 결과 `{status, error}`

## 완료 조건

- `pnpm vitest run apps/host/src/mcp.test.ts apps/host/src/wiring.test.ts` 통과(`mcp_001_*`)
- `pnpm check` 통과

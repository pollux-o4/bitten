# RELAY-001: 아웃바운드 릴레이 터널 프로토콜

- 상태: proposed · 상위: `PRD` · 결정: `ADR-0038`

## 계약

1. **프레임 종류**: 릴레이 터널은 `req`(HTTP 요청), `res`(HTTP 응답), `ping`, `pong` 네 가지 프레임을 주고받는다.
2. **바이너리 인코딩**: `encodeFrame`·`decodeFrame`은 `[4바이트 빅엔디안 헤더 길이][UTF-8 JSON 헤더][선택적 본문 바이트]` 형식의 길이 접두 바이너리를 사용한다.
3. **크기·무결성 제한**: `decodeFrame`은 전체 길이가 8 MiB(8,388,608 바이트)를 초과하거나 잘림·손상·스키마 불일치가 있는 입력에 `{ error: string }`을 반환한다.
4. **Hop-by-hop 헤더 정리**: `stripHopHeaders`는 `connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `proxy-*` 헤더를 대소문자 구분 없이 제거하고 `cookie` 등 종단 간 헤더는 유지한다.
5. **동시 요청 테이블**: `createRequestTable(max = 64)`는 미완료 요청 수가 `max`에 도달하면 `open()`에서 `undefined`를 반환하고, `settle(id, res)`로 완료 처리하며, 발급한 `id`는 재사용하지 않고 단조 증가한다.
6. **원격 표시 필수**: 호스트 릴레이 클라이언트는 로컬 호스트로 전달하는 모든 요청에 `x-forwarded-for` 헤더를 붙여 원격 요청으로 표시한다(`SHARE-001` 보안상 루프백 방장으로 오인 금지).

## 검증

- 단위: `relay_001_*` (`packages/contracts/src/relay.test.ts`), `relay_001_client_*` (`apps/host/src/relay-client.test.ts`)

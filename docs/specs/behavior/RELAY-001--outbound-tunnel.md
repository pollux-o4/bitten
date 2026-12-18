# RELAY-001: 아웃바운드 릴레이 터널 프로토콜(종단간 암호화)

- 상태: proposed · 상위: `PRD` · 결정: `ADR-0039`

## 계약

1. **프레임 종류**: 릴레이 터널은 `req`(HTTP 요청), `res`(HTTP 응답), `ping`, `pong` 네 가지 프레임을 주고받는다.
2. **바이너리 인코딩**: `encodeFrame`·`decodeFrame`은 `[4바이트 빅엔디안 헤더 길이][UTF-8 JSON 헤더][선택적 본문 바이트]` 형식의 길이 접두 바이너리를 사용한다.
3. **크기·무결성 제한**: `decodeFrame`은 전체 길이가 8 MiB(8,388,608 바이트)를 초과하거나 잘림·손상·스키마 불일치가 있는 입력에 `{ error: string }`을 반환한다.
4. **Hop-by-hop 헤더 정리**: `stripHopHeaders`는 `connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `proxy-*` 헤더를 대소문자 구분 없이 제거하고 `cookie` 등 종단 간 헤더는 유지한다.
5. **동시 요청 테이블**: `createRequestTable(max = 64)`는 미완료 요청 수가 `max`에 도달하면 `open()`에서 `undefined`를 반환하고, `settle(id, res)`로 완료 처리하며, 발급한 `id`는 재사용하지 않고 단조 증가한다.
6. **원격 표시 필수**: 호스트 릴레이 클라이언트는 로컬 호스트로 전달하는 모든 요청에 `x-forwarded-for` 헤더를 붙여 원격 요청으로 표시한다(`SHARE-001` 보안상 루프백 방장으로 오인 금지).

7. **눈먼 중계**: 중계 서버는 폰 소켓(`/r/<방 ID>/e2e`)과 PC 터널(`/tunnel?room=<토큰>`) 사이에서 `[u32 세션][u8 종류][내용]`으로 바이트만 옮기고, 내용을 해석·저장하지 않는다. HTTP로는 고정 안내 페이지와 `/sw.js`만 준다.
8. **종단간 암호화**: `req`·`res` 프레임은 폰과 PC 사이에서만 열린다. ECDH P-256(폰 임시키 × PC 고정키·PC 임시키) → HKDF-SHA256(salt=psk, 대화 기록 묶음) → 방향별 AES-256-GCM. nonce는 방향별 순번이고, 변조·재전송·순서 바뀜은 채널을 닫는다.
9. **키 전달**: PC 공개키와 psk는 페어링 링크의 `#` 뒤 조각(`&k=<공개키>.<psk>`)으로만 전달한다(서버 요청에 실리지 않음). PC 개인키·psk는 데이터 폴더 `relay-e2e.json`(0600)에만 둔다.
10. **방 ID 분리**: 주소에 보이는 방 ID는 방 토큰의 SHA-256 앞 16바이트. 방 ID로는 PC 터널을 열 수 없다(4401).
11. **배포 판**: 기본은 Cloudflare Worker + 방마다 Durable Object(`deploy/relay-cf`). 같은 프로토콜의 Node 판(`scripts/dev/relay-server.ts`)은 시험·대체용이며 배포 뒤 옛 인스턴스 잔류를 막으려 10분마다 PC 터널을 회전한다. 폰 서비스 워커는 터널 교체 직후 끊긴 GET을 한 번 다시 보낸다.
12. **남은 위험**: 안내 페이지·`/sw.js`는 중계가 준다. 중계 운영자가 이 둘을 바꾸면 키를 빼낼 수 있다(웹 E2E 공통 한계). 크기·시각 같은 메타데이터는 중계에 보인다.

## 검증

- 단위: `relay_001_*` (`packages/contracts/src/relay.test.ts`, `packages/contracts/src/e2e.test.ts`)
- 시나리오: `apps/host/features/RELAY-001.feature`(왕복·암호문만 보임·틀린 psk·방 ID로 행세 불가·터널 교체)

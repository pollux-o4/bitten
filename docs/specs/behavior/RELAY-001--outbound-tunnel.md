# RELAY-001: 아웃바운드 릴레이 터널 프로토콜(종단간 암호화)

- 상태: proposed · 상위: `PRD` · 결정: `ADR-0039`

## 계약

1. **프레임 종류**: 릴레이 터널은 `req`(HTTP 요청), `res`(HTTP 응답), `ping`, `pong` 네 가지 프레임 송수신.
2. **바이너리 인코딩**: `encodeFrame`·`decodeFrame`은 `[4바이트 빅엔디안 헤더 길이][UTF-8 JSON 헤더][선택적 본문 바이트]` 형식의 길이 접두 바이너리 사용.
3. **크기·무결성 제한**: `decodeFrame`은 전체 길이가 8 MiB(8,388,608 바이트)를 초과하거나 잘림·손상·스키마 불일치가 있는 입력에 `{ error: string }` 반환.
4. **Hop-by-hop 헤더 정리**: `stripHopHeaders`는 `connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `proxy-*` 헤더를 대소문자 구분 없이 제거하고 `cookie` 등 종단 간 헤더 유지.
5. **동시 요청 테이블**: `createRequestTable(max = 64)`는 미완료 요청 수가 `max`에 도달하면 `open()`에서 `undefined` 반환, `settle(id, res)`로 완료 처리, 발급한 `id`는 재사용 없이 단조 증가.
6. **원격 표시 필수**: 호스트 릴레이 클라이언트는 로컬 호스트로 전달하는 모든 요청에 `x-forwarded-for` 헤더를 붙여 원격 요청 표시(`SHARE-001` 보안상 루프백 방장으로 오인 금지).

7. **눈먼 중계**: 중계 서버는 폰 소켓(`/r/<방 ID>/e2e`)과 PC 터널(`/tunnel?room=<토큰>`) 사이에서 `[u32 세션][u8 종류][내용]`으로 바이트만 전달, 내용 해석·저장 금지. HTTP로는 고정 안내 페이지와 `/sw.js`만 응답.
8. **종단간 암호화**: `req`·`res` 프레임은 폰과 PC 사이에서만 해독. ECDH P-256(폰 임시키 × PC 고정키·PC 임시키) → HKDF-SHA256(salt=psk, 대화 기록 묶음) → 방향별 AES-256-GCM. nonce는 방향별 순번, 변조·재전송·순서 바뀜 시 채널 종료.
9. **키 전달**: PC 공개키와 psk는 페어링 링크의 `#` 뒤 조각(`&k=<공개키>.<psk>`)으로만 전달(서버 요청에 미포함). PC 개인키·psk는 데이터 폴더 `relay-e2e.json`(0600)에만 보관.
10. **방 토큰·방 ID 분리**: 방 토큰은 각 PC가 첫 기동 시 자체 생성하는 32자 이상 base64url 비밀(데이터 폴더 `relay-token`, `0600`). 중계는 등록 목록(`RELAY_ROOM_TOKENS`) 없이 형식(`isRoomToken`)만 검사하며 형식 불일치 접속은 `4401` 종료. 주소에 보이는 방 ID는 방 토큰의 SHA-256 앞 16바이트이며 방 ID로는 PC 터널 개설 불가(`4401`).
11. **제품 중계·배포 판**: 호스터의 Cloudflare 등 별도 설치·등록 없이 개발자 운영 제품 중계(`wss://bitten-relay.orix2654.workers.dev`, Cloudflare Worker + 방별 Durable Object, `deploy/relay-cf`) 단일 사용. host는 `BITTEN_RELAY_URL` 미설정 시 제품 중계 사용, `off` 설정 또는 가짜 모드(`BITTEN_FAKE=1`) 시 비활성화. 같은 프로토콜의 Node 판(`scripts/dev/relay-server.ts`)은 시험·대체용이며 배포 뒤 옛 인스턴스 잔류 방지를 위해 10분마다 PC 터널 회전. 폰 서비스 워커는 터널 교체 직후 끊긴 GET 1회 재전송.
12. **남은 위험**: 안내 페이지·`/sw.js`는 중계 제공. 중계 운영자가 이 둘을 변조하면 키 탈취 가능(웹 E2E 공통 한계). 크기·시각 등 메타데이터는 중계에 노출.

## 검증

- 단위: `relay_001_*` (`packages/contracts/src/relay.test.ts`, `packages/contracts/src/e2e.test.ts`, `apps/host/src/relay-identity.test.ts` — `relay_001_default_relay_with_self_made_token`·`relay_001_off_and_fake_mode_open_no_tunnel`·`relay_001_room_token_shape`)
- 시나리오: `apps/host/features/RELAY-001.feature`(왕복·암호문만 보임·틀린 psk·방 ID로 행세 불가·터널 교체)

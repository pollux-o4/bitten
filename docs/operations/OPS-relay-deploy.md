# OPS-004 · 아웃바운드 릴레이 서버 배포·운영

- 대상: `RELAY-001` (`ADR-0039`) 아웃바운드 WebSocket 릴레이 (`deploy/relay/Dockerfile`, `scripts/dev/relay-server.ts`)
- 배포는 외부 공개 작업이므로 매번 승인 후 실행한다.

## 환경변수

| 변수                | 필수        | 기본값     | 설명                                                        |
| ------------------- | ----------- | ---------- | ----------------------------------------------------------- |
| `RELAY_ROOM_TOKENS` | 필수        | 없음       | 허용할 방 토큰 목록(쉼표 구분). 미일치 접속은 `4401`로 종료 |
| `RELAY_PORT`        | 선택        | `8787`     | 컨테이너 내부 HTTP·WebSocket 수신 포트                      |
| `RELAY_HOST`        | 선택        | `0.0.0.0`  | 컨테이너 내부 바인드 주소                                   |
| `RELAY_STATIC_DIR`  | 이미지 기본 | `/app/web` | 안내 페이지(`index.html`)와 빌드된 `sw.js` 위치             |

## TLS·프록시 구성

- 종단 TLS는 앞단 리버스 프록시에서 종료하고 내부 컨테이너 `RELAY_PORT`로 평문 전달한다.
- 앞단 프록시는 `/tunnel`·`/r/<방 ID>/e2e` WebSocket 업그레이드와 `/r/<방 ID>/`·`/sw.js` GET을 전달한다.
- 내용은 종단간 암호문이라 TLS를 앞단에서 끊어도 중계가 볼 수 있는 것은 메타데이터(크기·시각)뿐이다.

## 보안·로그 원칙

- 중계는 암호문을 메모리에서만 옮기며 저장하지 않는다. 주소의 방 ID는 토큰 해시라 로그에 남아도 PC 행세에 못 쓴다.
- `RELAY_ROOM_TOKENS`, 쿼리 `room` 값, `cookie`, `authorization` 헤더는 액세스 로그와 에러 로그에서 제외한다.
- 컨테이너는 비루트(`node`) 사용자로 실행한다.

## 롤백 절차

1. 앞단 프록시 또는 컨테이너 오케스트레이터에서 직전 안정 이미지 태그(이전 리비전)로 트래픽을 전환한다.
2. 토큰 유출이 의심되면 `RELAY_ROOM_TOKENS`에서 해당 토큰을 제거하고 재기동해 기존 터널 연결을 즉시 차단한다.
3. 롤백 후 `/r/<방 ID>/` 안내 페이지 `200`과 미등록 토큰 `/tunnel` `4401` 거절을 확인한다.

## Cloudflare 판(기본, 운영 중)

- 위치: `deploy/relay-cf/`(Worker + 방마다 Durable Object, 잠자는 웹소켓). 같은 프로토콜이라 PC·폰 코드는 그대로.
- 비용: 연결이 쉬는 동안 과금이 거의 없다(Workers 유료 플랜 기본료 + 메시지 수).
- 첫 배포: `cd deploy/relay-cf && npx wrangler login` → `npx wrangler secret put RELAY_ROOM_TOKENS` → `npx wrangler deploy`.
- PC `.env`: `BITTEN_RELAY_URL=wss://bitten-relay.<계정>.workers.dev`.
- Cloud Run 판(위 절)은 대체용. 상시 연결로 인스턴스가 쉬지 않아 비용이 커서 서비스는 내려 두었다.
- 차이: 틀린 토큰은 업그레이드 뒤 `4401`로 닫는다. 방이 DO 단위로 갈려 다른 방 소켓에 닿을 길이 없다. 터널 회전이 필요 없다.

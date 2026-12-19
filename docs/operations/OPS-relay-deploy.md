# OPS-004 · 아웃바운드 릴레이 서버 배포·운영

- 대상: `RELAY-001` (`ADR-0039`) 아웃바운드 WebSocket 릴레이 (`deploy/relay-cf`, 대체용 `deploy/relay/Dockerfile`·`scripts/dev/relay-server.ts`)
- 운영 방식: 개발자 운영 제품 중계 단일 인스턴스(`wss://bitten-relay.orix2654.workers.dev`). 호스터의 Cloudflare 등 별도 설치·등록 없음.
- 배포는 외부 공개 작업: 매번 승인 후 실행.

## 환경변수

- 방 토큰 등록 목록(`RELAY_ROOM_TOKENS`) 폐지. 각 PC가 첫 기동 시 자체 생성하는 32자 이상 base64url 비밀(데이터 폴더 `relay-token`, `0600`)을 사용하며, 중계는 형식(`isRoomToken`)만 검사해 형식 불일치 접속은 `4401`로 종료.

| 변수               | 필수        | 기본값     | 설명                                            |
| ------------------ | ----------- | ---------- | ----------------------------------------------- |
| `RELAY_PORT`       | 선택        | `8787`     | 컨테이너 내부 HTTP·WebSocket 수신 포트          |
| `RELAY_HOST`       | 선택        | `0.0.0.0`  | 컨테이너 내부 바인드 주소                       |
| `RELAY_STATIC_DIR` | 이미지 기본 | `/app/web` | 안내 페이지(`index.html`)와 빌드된 `sw.js` 위치 |

## TLS·프록시 구성

- 종단 TLS는 앞단 리버스 프록시에서 종료, 내부 컨테이너 `RELAY_PORT`로 평문 전달.
- 앞단 프록시는 `/tunnel`·`/r/<방 ID>/e2e` WebSocket 업그레이드와 `/r/<방 ID>/`·`/sw.js` GET 전달.
- 내용은 종단간 암호문. 앞단 TLS 종료 시에도 중계 노출 정보는 메타데이터(크기·시각) 한정.

## 보안·로그 원칙

- 중계는 암호문을 메모리에서만 전달, 미저장. 주소의 방 ID는 토큰 해시로 로그 노출 시에도 PC 행세 불가.
- 쿼리 `room` 값(방 토큰), `cookie`, `authorization` 헤더는 액세스 로그·에러 로그에서 제외.
- 컨테이너는 비루트(`node`) 사용자로 실행.

## 롤백 절차

1. 앞단 프록시 또는 컨테이너 오케스트레이터에서 직전 안정 이미지 태그(이전 리비전)로 트래픽 전환.
2. 방 토큰 유출 의심 시 해당 PC의 데이터 폴더 `relay-token` 삭제 후 host 재기동으로 새 토큰 발급(기존 방 ID·터널 무효화).
3. 롤백 후 `/r/<방 ID>/` 안내 페이지 `200`과 형식 불일치 토큰 `/tunnel` `4401` 거절 확인.

## Cloudflare 판(기본, 운영 중)

- 위치: `deploy/relay-cf/`(Worker + 방별 Durable Object, 잠자는 웹소켓). 동일 프로토콜로 PC·폰 코드 공용.
- 주소: 개발자 운영 제품 중계 단일(`wss://bitten-relay.orix2654.workers.dev`).
- 비용: 유휴 연결 과금 거의 없음(Workers 유료 플랜 기본료 + 메시지 수).
- 배포(개발자 전용): `cd deploy/relay-cf && npx wrangler login` → `npx wrangler deploy` (별도 시크릿·등록 목록 없음).
- 호스터 PC 설정: 별도 설치·등록·`.env` 설정 없음. host는 `BITTEN_RELAY_URL` 미설정 시 제품 중계 기본 사용, `BITTEN_RELAY_URL=off` 또는 가짜 모드(`BITTEN_FAKE=1`) 시 비활성화.
- Cloud Run 판(위 절)은 대체용. 상시 연결로 인스턴스 유휴 불가·비용 과다로 서비스 중단 상태.
- 차이: 형식 불일치 토큰은 업그레이드 뒤 `4401`로 종료. 방별 DO 분리로 타 방 소켓 간섭 불가. 터널 회전 없음.

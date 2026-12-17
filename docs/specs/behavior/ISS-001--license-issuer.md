# ISS-001 · 베타 라이선스 발급 봇(Discord · Ko-fi)

- 상태: draft · 상위: `ADR-0013` 0단계 · 짝: `LIC-001`(앱 쪽 확인)

Ko-fi 멤버십이 Discord 역할을 주고, 발급 봇은 그 역할만 보고 서명 토큰을 준다. 결제 정보는 보지 않는다.

1. 요청한 사람의 서버 역할에 후원 역할이 있으면 발급, 없으면 `no-role`로 거절한다.
2. 본문은 `LIC-001` 형식 `{plan: 'pro', holder: 'discord:<사용자 id>', issuedAt, expiresAt}`. `expiresAt = issuedAt + 31일`(한 달). 결제 재시도·갱신 지연의 여유는 앱 유예(`LIC-001` 8)가 맡는다. 후원이 끊기면 Ko-fi가 역할을 회수하므로 재발급이 막히고, 받은 토큰은 만료 후 체험·무료로 돌아간다.
3. 같은 사람은 24시간에 3회까지(`rate`). 표시 이름·이메일은 토큰에 넣지 않는다.
4. 서명 개인키는 발급 서버만 가진다(`BITTEN_ISSUER_KEY`). 토큰·키는 로그에 남기지 않는다. 앱에는 공개키만 들어간다.
5. 토큰 본문 스키마의 정본은 contracts `LicenseBody` — 발급 봇과 host가 같은 스키마를 쓴다.

## 전송

- Discord HTTP 상호작용(Interactions Endpoint URL). 상시 연결 없이 요청마다 처리 → 서버리스(Cloud Run)에서 PC 없이 운영.
- 요청은 Discord 앱 공개키 서명(Ed25519)이 맞을 때만 처리, 아니면 401. 연결 확인(PING)에는 PONG.
- `/license` 답은 본인만 보임(ephemeral). 명령 등록은 1회 `pnpm --filter @bitten/issuer register`.
- 24시간 횟수 기록은 인스턴스 밖 저장소(Firestore)에 둔다 — 재시작·인스턴스 교체에도 이어진다. 동시 요청 경합으로 하루 1~2회 초과는 감수.
- 개인키는 Secret Manager → 환경 변수로만 주입. 키 생성 `pnpm --filter @bitten/issuer keygen`.

## 결제 웹훅

- 결제 대행 웹훅은 서명 헤더(`ts=...;h1=...`)를 HMAC-SHA256 + `timingSafeEqual`로 검증한다.
- 타임스탬프가 허용 범위(기본 300초) 밖이거나 헤더가 깨졌으면 거절한다.
- `transaction.completed` 이벤트만 `{orderId, email, plan: 'pro'}`로 변환하고, 그 외 이벤트나 필수 필드 누락은 무시(`ignore`)한다.
- 웹훅 비밀키는 환경 변수로만 주입하고, 이메일·비밀키는 로그에 남기지 않는다.
- 대기자 등록(`POST /waitlist`, 2KiB 이하)은 이메일·동의 검증과 IP당 분당 5회 제한을 적용하고 중복 이메일은 200으로 무시한다.
- 대기자 수 조회(`GET /waitlist/count`)와 `OPTIONS` 응답은 `WAITLIST_ORIGIN` 단일 출처 CORS만 허용하며 이메일 원문은 로그에 남기지 않는다.

## 토스페이먼츠 결제

- `GET /buy`에서 토스페이먼츠 결제위젯 v2를 열고 `POST /payments/toss/order`로 서버 가격(`BITTEN_PRICE_KRW`)과 무작위 `orderId`를 받아 결제한다.
- `GET /payments/toss/success`는 저장된 금액과 일치할 때만 토스 confirm API를 호출하고, `DONE`이면 기존 발급 경로로 라이선스 키를 발급한다(같은 `orderId` 멱등).
- `TOSS_SECRET_KEY`·`TOSS_CLIENT_KEY`·`BITTEN_PRICE_KRW`는 환경 변수로만 주입하며, 미설정 시 503으로 거절한다.

## 검증

- `apps/issuer/features/ISS-001.feature`(Gherkin): 역할 판정, 만료 31일, 횟수 제한(재시작 후 유지), Discord 서명 거부·PING·본인만 보이는 답, host 확인기 왕복 통과.

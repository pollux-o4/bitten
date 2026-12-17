# SHARE-016 · 방장 본인 폰 페어링(QR)

- 상태: draft · 상위: `PRD` 함께 쓰기 · 경계: `SHARE-001` · 방 계정: `SHARE-005`

방장이 tailnet 밖 주소(예: `tailscale serve` HTTPS에서 Tailscale 사용자 헤더가 없거나 다른 브라우저로 접속)에서 본인 폰으로 열면 초대 게이트(`SHARE-001` 11)에 막힌다. 이 PC에서 1회용 페어링 코드를 발급해 폰을 방장 기기로 등록한다.

## 페어링 코드와 토큰

1. 발급(`issue`): 이 PC(루프백)에서 온 요청만 허용한다. 원격 요청은 `forbidden`(`403`)으로 거절한다.
2. 코드: 32바이트 무작위 `base64url`, 1회용, 수명 2분. 저장은 SHA-256 해시만(평문 저장·로그 금지).
3. 교환(`claim`): 유효한 코드를 32바이트 무작위 `base64url` 방장 기기 토큰으로 교환한다. host는 토큰의 SHA-256 해시만 저장한다.
4. 실패 판정: 없는 코드나 빈 값은 코드 존재 여부를 드러내지 않게 모두 `invalid`로 거절한다. 코드가 일치할 때만 만료(`expired`)와 재사용(`used`)을 구분한다.
5. 검증(`verify`)과 일괄 회수(`revokeAll`): 저장된 해시와 일치하는 토큰만 방장 기기로 인정한다. `revokeAll`을 호출하면 기존에 발급된 모든 토큰과 미사용 코드가 즉시 무효가 된다.

## 화면

- PC 설정: QR 1장(2분 유효 · 만료 시 다시 만들기)과 「연결된 내 기기 모두 해제」.
- 폰: 카메라로 QR 스캔 → 별도 초대·로그인 없이 방장 화면으로 열림.

## 라우트 제안(배선 예정)

- `POST /api/owner/pair`: 루프백(이 PC) 전용. `issue(fromLoopback)` 호출 후 `{ code, expiresAt }` 반환(원격 `403`).
- `POST /api/owner/claim`: 열린 경로. `{ code }`로 `claim(code)` 호출 후 방장 기기 토큰을 `HttpOnly; Secure; SameSite=Strict; Path=/` 쿠키로 발급(`invalid` `401`, `expired` `410`, `used` `409`).
- 일괄 해제: 방장 전용 경로에서 `revokeAll()` 호출.

## 검증

- `SHARE-016.feature`(host Gherkin): 정상 발급·교환·검증, 원격 발급 거부, 2분 만료, 1회용 재사용 거부 및 없는 코드 `invalid`, `revokeAll` 후 토큰 무효.

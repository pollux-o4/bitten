# LIC-001 · Pro 라이선스 오프라인 확인과 14일 체험

- 상태: draft · 상위: `PRD` · 결정: `ADR-0013`(결제 수단과 무관한 앱 쪽만 정한다)

## 라이선스 토큰

1. 토큰은 `base64url(본문).base64url(서명)`. 서명은 Ed25519, 앱은 내장 공개키로만 확인한다.
2. 확인은 네트워크를 쓰지 않는다. 형식 오류 `format`, 서명 불일치 `signature`, 본문 스키마 위반 `payload`로 거절한다.
3. 본문: `{plan: 'pro', holder, issuedAt, expiresAt?}`(ms). `expiresAt`이 없으면 평생.

## 이용 등급

4. 등급은 `pro` > `trial` > `free` 순으로 판정한다. 유효한(만료 전) 라이선스가 있으면 `pro`.
5. 체험은 첫 이미지를 만든 순간 시작해 14일. 첫 이미지 전에는 체험이 시작되지 않는다(`free`).
6. 첫 이미지 시각은 한 번 정하면 바꾸지 않는다: 그림을 모두 지워도 체험이 다시 시작되지 않는다.
7. 시계를 되돌려도 체험이 늘지 않는다: 체험 시작 시각보다 이른 현재 시각은 체험 끝으로 본다.
8. 결제 기간이 끝나도(`expiresAt`) 유예 3일(domain `GRACE_MS`) 동안은 `pro`다. 유예 중이면 `GET /api/plan`에 `graceEndsAt`을 주고, 화면은 "결제 확인 필요 · {n}일 남음" + 「새 토큰 받기」 배너를 띄운다. 유예가 끝나면 `free`(실행 잠금·데이터 유지, `LIC-002` 3).
9. 시계를 되돌려도 만료가 늦춰지지 않는다: 이 기기가 본 가장 늦은 시각(`seenAt`, 한 시간에 한 번 기록)보다 이른 현재 시각은 그 시각으로 판정한다.

## 화면·API

- `GET /api/plan` → `{tier, trialEndsAt?, graceEndsAt?, reportConsent}`, `PUT`으로 토큰 등록(실패 400 `license.invalid`)·동의 변경. 공개키는 `BITTEN_LICENSE_KEY`(`CFG-001`, 비면 Pro 없음).
- 설정 › 이용 칸: 등급·체험 남은 날, 오류 보고 스위치(`REP-001`).

## 화면(검수: `App/설정/이용 등급`)

- 등급·체험 남은 날 · 유예 중이면 앱 위 배너 한 줄 "결제 확인 필요 · {n}일 남음" + 「새 토큰 받기」(작업은 막지 않음, `UI-012` 4) · 「Pro에 포함된 것」 목록(domain `PRO_FEATURES`에서 생성, 손 목록 없음).

## 검증

- `apps/host/features/LIC-001.feature`(host Gherkin): 오프라인 확인, 위조·형식 거절, 등급 판정, 시계 되돌림(체험·라이선스), 유예 3일, 지워도 체험 재시작 없음. 화면은 `apps/web/e2e/plan.spec.ts`. 유예 배너·포함 목록 연결은 `lic_001_grace_wiring`.

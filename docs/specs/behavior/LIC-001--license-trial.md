# LIC-001 · Pro 라이선스 오프라인 확인과 14일 체험

- 상태: draft · 상위: `PRD` 수익 모델 · 결정: `ADR-0013`(proposed — 결제 수단과 무관한 앱 쪽만 정한다)

## 라이선스 토큰

1. 토큰은 `base64url(본문).base64url(서명)`. 서명은 Ed25519, 앱은 내장 공개키로만 확인한다.
2. 확인은 네트워크를 쓰지 않는다. 형식 오류 `format`, 서명 불일치 `signature`, 본문 스키마 위반 `payload`로 거절한다.
3. 본문: `{plan: 'pro', holder, issuedAt, expiresAt?}`(ms). `expiresAt`이 없으면 평생.

## 이용 등급

4. 등급은 `pro` > `trial` > `free` 순으로 판정한다. 유효한(만료 전) 라이선스가 있으면 `pro`.
5. 체험은 첫 이미지를 만든 순간 시작해 14일. 첫 이미지 전에는 체험이 시작되지 않는다(`free`).
6. 시계를 되돌려도 체험이 늘지 않는다: 체험 시작 시각보다 이른 현재 시각은 체험 끝으로 본다.

## 검증

- `apps/host/features/LIC-001.feature`(host Gherkin): 오프라인 확인, 위조·형식 거절, 등급 판정, 시계 되돌림.

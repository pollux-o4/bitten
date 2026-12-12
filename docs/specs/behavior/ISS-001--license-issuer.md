# ISS-001 · 베타 라이선스 발급 봇(Discord · Ko-fi)

- 상태: draft · 상위: `ADR-0013` 0단계 · 짝: `LIC-001`(앱 쪽 확인)

Ko-fi 멤버십이 Discord 역할을 주고, 발급 봇은 그 역할만 보고 서명 토큰을 준다. 결제 정보는 보지 않는다.

1. 요청한 사람의 서버 역할에 후원 역할이 있으면 발급, 없으면 `no-role`로 거절한다.
2. 본문은 `LIC-001` 형식 `{plan: 'pro', holder: 'discord:<사용자 id>', issuedAt, expiresAt}`. `expiresAt = issuedAt + 35일`(월 갱신 + 여유). 후원이 끊기면 Ko-fi가 역할을 회수하므로 재발급이 막히고, 받은 토큰은 만료 후 체험·무료로 돌아간다.
3. 같은 사람은 24시간에 3회까지(`rate`). 표시 이름·이메일은 토큰에 넣지 않는다.
4. 서명 개인키는 발급 봇만 가진다(`BITTEN_ISSUER_KEY`, `.env`). 토큰·키는 로그에 남기지 않는다. 앱에는 공개키만 들어간다.
5. 토큰 본문 스키마의 정본은 contracts `LicenseBody` — 발급 봇과 host가 같은 스키마를 쓴다.

## 전송

- Discord 슬래시 명령 `/license`, 답은 본인만 보임(ephemeral). 키 생성 `pnpm --filter @bitten/issuer keygen`(.env 한 줄 형식), 실행 `pnpm --filter @bitten/issuer start`.

## 검증

- `apps/issuer/features/ISS-001.feature`(Gherkin): 역할 판정, 만료 35일, 횟수 제한, host 확인기 왕복 통과.

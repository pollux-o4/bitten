# m2 · 들이기·계정·로그인

- 목표: `goal-pro` · 선행: 없음 · 계약: `SHARE-001`(초대) · `SHARE-005`(닉네임·비밀번호·복구 비밀번호) · `SHARE-004`(패스키) · `LIC-003`
- 검사: SHARE-001, SHARE-005, SHARE-004, lic_003_invite, share_005_login_wiring
- 리팩토링: 계정·초대·패스키 · 로그인·잠금 대기 규칙을 domain 한곳으로, 라우트는 얇게 · SOLID·SSoT·GoF·복잡도, 테스트는 핵심만

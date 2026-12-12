# m2 · 믿음 수준별 접속 방식

- 목표: `goal-sharing` · 근거: `ADR-0017` · 계약: `SHARE-002`
- 검사: SHARE-002, ui_008_remote_state, share_002_settings_wired, share_002_trust_remembered

## 범위

- 초대 전 "누구와 같이 쓰나요?" 한 번, 수준별 Tailscale 준비 안내와 `stranger` 접근 규칙 복사.
- 설정 화면 연결: `SharePanel`을 설정에 붙이고 `ip`를 실제 `/api/remote`에서 받기(`m1` host 구현과 함께, Playwright `share_002_settings_wired`).
- 고른 수준을 기기에 기억(`share_002_trust_remembered`) → 구현 시 `SHARE-002` 규칙에 다시 추가.

## 완료 조건

- `SHARE-002.feature` 통과, Storybook `App/설정/함께 쓰기` 수준별 상태.
- 출시 전 실제 tailnet에서 접근 규칙 확인(`ADR-0017` 확인 필요).

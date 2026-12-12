# m2 · 믿음 수준별 접속 방식

- 목표: `goal-sharing` · 근거: `ADR-0017` · 계약: `SHARE-002`
- 검사: SHARE-002, ui_008_remote_state

## 범위

- 초대 전 "누구와 같이 쓰나요?" 한 번, 수준별 Tailscale 준비 안내와 `stranger` 접근 규칙 복사.
- 설정 화면 연결(실제 host API)은 `m1` host 구현과 함께.

## 완료 조건

- `SHARE-002.feature` 통과, Storybook `App/설정/함께 쓰기` 수준별 상태.
- 출시 전 실제 tailnet에서 접근 규칙 확인(`ADR-0017` 확인 필요).

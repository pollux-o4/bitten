# m1 · 함께 쓰기 1차 host

- 목표: `goal-sharing` · 선행: `ADR-0016` 확정 · 계약: `SHARE-001`
- 검사: share_001_invite_single_use, share_001_invite_hash_only, share_001_invite_rate_limit, share_001_rejects_graph_fields, share_001_audit_without_prompt, share_001_member_scope, share_001_member_forbidden_routes, share_001_body_limits, share_001_queue_cap, share_001_no_upload, share_001_off_when_funnel, share_001_kick_revokes

## 범위

- host에 참여자 정책 객체 하나(초대·세션·허용 목록·한도 판정)와 초대·참여·생성 라우트.
- 화면 문구·스토리는 이미 있음(`App/설정/함께 쓰기` · `App/홈/참여`) — 가짜 host 대신 실제 API에 연결.

## 완료 조건

- Vitest: `ADR-0016` 위협 표의 검사 이름(`share_001_*`)이 모두 존재하고 통과한다(표의 행 = 테스트).
- `SHARE-001.feature`에 초대 1회용·내보내기 후 401 사례 추가, 통과.
- Playwright: 초대 링크 → 이름 → 공개 워크플로 「만들기」 → "내가 만든 그림"(가짜 ComfyPort).

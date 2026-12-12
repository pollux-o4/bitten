# m3 · 보호 모드(게스트 tailnet + bitten 전용 노드)

- 목표: `goal-sharing` · 선행: `m2` · 근거: `ADR-0017` 대안(후속 재검토) · 승인: 새 도구(tsnet 사이드카) 도입
- 검사: share_002_guest_node_only_serve, share_002_guest_node_keeps_personal

## 범위

- 「잘 모르는 사람」 선택 시 접근 규칙 붙여넣기 대신 게스트 tailnet에 bitten 전용 노드만 가입(OS tailscaled는 개인 tailnet 유지).
- 재검토 조건: 참여자 수 증가 또는 접근 규칙 붙여넣기 실패 보고.

## 완료 조건

- 게스트 tailnet에서 bitten 노드의 serve 포트만 응답(`share_002_guest_node_only_serve`), 개인 tailnet 연결 유지(`share_002_guest_node_keeps_personal`).

# m3 · 실제 업데이트 연결

- 목표: `goal-desktop` · 앱이 시작할 때 새 버전을 확인하고, 동의 후 설치하며, 실패하면 이전 버전으로 되돌린다 · 선행: `m2`
- 근거: `ADR-0020` · 계약: `DESK-002` 갱신
- 검사: desk_002_checks_on_launch, desk_002_asks_before_install
- 승인: 서명 키쌍 생성·공개키 등록(사람), 첫 Releases 업로드

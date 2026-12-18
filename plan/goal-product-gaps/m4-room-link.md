# M4 방 연결·워크플로 공유·작업 위임

- 목표: 두 방장의 승인으로 방 연결, 연결된 방의 공개 워크플로·GPU를 내 화면 하나에서 실행, 결과는 맡긴 사람 방으로 회수
- 선행: m3-colab-worker
- 근거: 방 목록 전환으로는 갤러리·대기열이 갈라짐(`ADR-0041`)
- 계약: SHARE-018 · ADR-0041 · SHARE-008 · SHARE-017 · HOST-008
- 검사: share_018_link_approve, share_018_delegate_sealed, share_018_e2e_one_surface
- 리팩토링: apps/web 호스트 목록 · 방 전환 경로 축소와 연결 자원 표시 통합

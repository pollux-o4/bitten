# M5 Colab만 있는 참여자가 들어간 방에 일꾼 제공

- 목표: 방 없이 Colab만 있는 사람이 참여자로 들어간 방에 일꾼 코드를 제공, 방장 승인 뒤 그 방 엔진의 일꾼으로 사용
- 선행: m3-colab-worker
- 근거: 방은 늘 켜진 기기에만 존재, Colab만 있는 사람은 참여자이자 GPU 제공자(`ADR-0041` 5), 약관 해석 확인이 선행 조건(`ADR-0040`)
- 계약: SHARE-018 · HOST-006 · ADR-0041 · ADR-0040
- 검사: share_018_member_worker_offer, share_018_member_worker_untrusted, share_018_e2e_member_worker
- 리팩토링: apps/host 엔진 등록 · 방장 등록과 참여자 제공 일꾼 등록 경로 단일화

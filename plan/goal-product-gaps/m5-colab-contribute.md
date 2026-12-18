# M5 Colab 방장의 다른 방 GPU 기여

- 목표: PC 없는 방장이 Colab 크레딧으로 연결된 방에 일꾼으로 기여
- 선행: m4-room-link
- 근거: GPU 기여 요구, 약관 범위 확인이 선행 조건(`ADR-0040`)
- 계약: ADR-0041 · ADR-0040
- 검사: share_room_link_colab_contribute, share_room_link_e2e_colab_contribute
- 리팩토링: packages/domain 작업 라우터 · 방 안 제공자와 연결된 방 제공자 배정 규칙 단일화

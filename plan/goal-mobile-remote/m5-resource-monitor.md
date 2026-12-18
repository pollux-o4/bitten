# M5 자원 모니터링·실행 가능 판정

- 목표: GPU·VRAM·디스크·세션 남은 시간, 사용자별 진행 작업과 누적 사용량 표시, 실행 전 VRAM·대기 시간 기반 가능 여부 판정(신호등)
- 선행: m4-workflow-lending
- 근거: 여러 호스트를 고를 때 가용 자원·대기·누가 쓰는지 확인 수단 부재
- 계약: HOST-007 · JOB-004
- 검사: HOST-007, host_007_live_stats, host_007_usage_by_user, host_007_runnable_verdict, host_007_host_picker_flow
- 리팩토링: apps/host 지표 수집 · 엔진·Colab 지표 수집을 포트 하나로 통일하고 판정 로직은 domain으로

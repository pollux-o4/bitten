# M1 오프라인 감지·자동 재연결 즉시화

- 목표: 네트워크 단절 시 폴링·SSE 타임아웃 대기 없이 브라우저 offline 이벤트를 즉시 반영해 연결 끊김 배너를 표시하고 복구 시 자동 재연결
- 근거: Android 에뮬레이터 비행기 모드 단절·복구 실측에서 복구 후 약 3초 내 자동 재연결은 동작하나 단절 직후 3초간 오프라인 배너 미표시 확인
- 계약: HOST-001 · NAV-001
- 검사: HOST-001, mobile_offline_banner_immediate, mobile_reconnect_auto_clear
- 리팩토링: apps/web 연결 상태 훅 · offline·online 이벤트와 SSE 재연결 상태 단일화

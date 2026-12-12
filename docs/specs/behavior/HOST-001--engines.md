# HOST-001 · 엔진 연결과 상태

- 설정: 엔진은 모두 host 데이터(SQLite)에 저장되고 화면에서 추가·수정·삭제한다. `BITTEN_ENGINES="<id>=<주소>,..."`는 첫 실행 초기값: id마다 한 번만 넣고 넣은 id를 기억해, 사용자가 지운 엔진은 다시 넣지 않는다(거킨 `@HOST-001`). 데몬은 127.0.0.1에만 바인딩(tailnet 노출은 `tailscale serve`).
- `/api/health`: 엔진마다 `system_stats`로 up/down, 장치 이름, `queue` 길이. 2초 안에 응답 없으면 down.
- `ram`: host 기기의 시스템 메모리(used/total GB). 엔진들이 같은 기기를 쓰므로 엔진마다 두지 않는다. 화면은 90% 넘으면 위험 색.
- 검증: `host_001_*`.

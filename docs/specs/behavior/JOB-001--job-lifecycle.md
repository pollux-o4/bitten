# JOB-001 · 작업 상태 전이

- 범위: 생성 작업 하나의 상태. 출처 Lumen JOB-001·002.
- 상태: `queued → running → done | failed`, `queued|running → canceled`. 끝 상태(done·failed·canceled)에서는 바뀌지 않는다.
- 사전 조건: 요청이 `CreateJobDto`를 통과하고 모델·엔진이 존재한다. 아니면 400, 작업을 만들지 않는다.
- 사후 조건
  - 제출 응답에 담긴 작업은 즉시 `GET /api/jobs`에 보인다(JOB-002: 제출한 것 = 보이는 것).
  - `progress`는 단조 증가, done이면 1이고 `assetIds`가 비어 있지 않다.
  - 엔진 오류·연결 끊김은 `failed` + `error` 문구. 다른 작업에 번지지 않는다.
- 검증: `job_001_*` (domain 전이 표 단위 테스트, host 통합 테스트는 가짜 ComfyPort).

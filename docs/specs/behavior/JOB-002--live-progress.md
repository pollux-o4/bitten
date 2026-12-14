# JOB-002 · 실시간 진행률과 미리보기

- 범위: 실행 중 작업의 단계 진행, 남은 시간, 잠재 미리보기. JOB-001 위에 얹는다.
- 원천: ComfyUI 웹소켓 `/ws?clientId=<엔진별 id>`. 프롬프트는 같은 `client_id`로 제출한다.
  - `progress{value,max,prompt_id}` → `progress = value/max`(KSampler 단계). 단조 증가(JOB-001).
  - 바이너리 미리보기 프레임은 지금 `executing` 중인 prompt에 귀속한다. 작업마다 최신 1장만 메모리에 둔다.
  - 웹소켓이 끊기면 HTTP 폴링(history·queue)만으로 상태를 계속 판정하고, 지수 백오프로 다시 붙는다.
- `JobDto`
  - `step`·`steps`: 현재/전체 단계(실행 중일 때).
  - `eta`: 남은 초. 첫 단계 이후 관측 속도로 계산, 모르면 없음.
  - `preview`: 미리보기가 있으면 `true`. 파일은 `GET /api/jobs/:id/preview`(image/jpeg, 캐시 금지).
  - 참여자(`SHARE-008`)는 자기 작업만 `GET /api/member/jobs/:id/preview`(같은 응답). 남의 작업은 `404`.
- 대기 사유·엔진 점유(정본: `apps/host/src/jobs/view.ts`). 내 작업 이야기와 남의 작업 이야기를 다른 자리에 둔다.
  - `JobDto.ahead`: 내 작업이 `queued`일 때 같은 엔진에서 먼저 들어온 대기·실행 작업 수. 결과 자리 HUD 「대기 중 / 앞에 n건 · 엔진」.
  - `EngineDto.busy`: 그 엔진에서 지금 도는 남의 작업의 누가(`owner`·`member`+이름)와 `step`·`steps`만. 내 작업이면 없다. 프롬프트·워크플로·미리보기·남은 시간은 담지 않는다.
  - 화면: 실행 단추 아래 고른 엔진 한 줄 「RTX 4090 · B님 생성 중 · 12/30단계」. 실행 전에도 보인다. 긴 이름은 줄바꿈(말줄임 없음).
  - 방장 목록·SSE에도 참여자 작업은 없다(`SHARE-008` 7). 남의 작업은 이 요약으로만 보인다.
  - 극한 시드: Storybook `App/홈/참여자 · 대기 중(극한)`(`OCCUPANCY_EXTREME`) · 보통 값 `App/홈/생성 · 대기 중`.
- 전달: `GET /api/events`(SSE)가 작업 목록이 바뀔 때마다 `jobs` 이벤트로 전체 목록을 보낸다. 웹은 SSE가 없거나 끊기면 적응형 폴링으로 돌아간다.
- 검증: `job_002_*`.

# HOST-007 · 자원 사용량과 실행 가능 판정

- 상태: draft · 상위: `PRD` 원격 · 엔진 상태: `HOST-001` · 모델 적합도: `WF-002` `fitOf` · 세션: `HOST-006` 6 · 방향: `ADR-0041`

여러 호스트(내 PC·내 Colab·친구 Colab)를 고를 때 무엇이 남았고, 누가 쓰고, 지금 돌릴 수 있는지 표시. GPU·VRAM·대기열은 기존 `health.engines`(`HOST-001`) 사용. 이 명세의 범위는 사람별 사용량과 실행 전 판정.

## 사용량

1. `GET API.usage` → `UsageDto {since, users[]}`(방장 전용). 사람 하나 = `{id, name, kind, runs, gpuSec, running}`.
2. 계산은 domain `foldUsage(jobs, keyOf)` 한 번 훑기(O(작업 수)). 사람별(`users[]`)과 워크플로별(`workflows[]`, 키 = 작업 `workflow` 또는 `custom`)을 같은 함수로 계산. `runs`는 `done` 작업 수, `gpuSec`은 `done` 작업의 (끝−시작) 초 합, `running`은 `queued`·`running` 수. 방장 작업은 `id:'owner'`로 묶음.
3. `active[]`: 지금 대기·진행 중인 작업 하나 = `{jobId, owner, name, workflow, status, progress}`. 봉인 작업(`SHARE-008`)의 프롬프트·값·결과 제외(누가·어떤 공개 워크플로·몇 %만). 진행 중 먼저, 같은 상태는 만든 순.
4. 참여자 이름은 `SHARE-001` 표시 이름. 내보낸 참여자는 목록 제외.

## 실행 가능 판정(신호등)

4. `GET API.runnable` (`:workflowId` = 워크플로 id, 선택 `?engine=`) → `RunnableDto`. 엔진을 주지 않으면 그 워크플로의 엔진.
5. 판정은 domain `judgeRunnable(input)` 하나. 순서대로 첫 해당:
   - 세션이 끝났으면 `no`·`session`. 세션 끝 = 판정 엔진의 `endsAt`(`HOST-006` 3)
   - 엔진이 `up`이 아니면 `no`·`down`
   - 필요 VRAM이 엔진 VRAM 전체보다 크면 `no`·`vram`. 필요 VRAM은 그 워크플로 `done` 작업에서 잰 최고 사용량(`peakVramGb`, 최근 값 중 최대)이 있으면 그 값, 없으면 모델 중 가장 큰 것 × `FIT_MARGIN`(`fitOf`와 같은 규칙)
   - 잰 값: 작업이 도는 동안 host가 그 엔진 `system_stats`의 (전체 − 남은 VRAM)을 이미 하는 상태 폴링 주기에 맞춰 보고 최대값을 작업 기록에 저장(추가 폴링 없음)
   - 시간이 정해진 엔진에서 끝나기 전에 못 마치면 `no`·`ending`(`leftSec`): 소요를 알면 (대기 + 한 번) > 남은 초, 모르면 남은 시간이 `HOST-006` 6 경고 시간 안
   - 대기열이 있으면 `wait`·`queue`, `waitSec` = 대기 수 × 예상 소요 초(기록이 없으면 생략)
   - 예상 소요 초는 domain `estimateSec`: 그 워크플로 `done` 평균, 기록이 없으면 그 엔진 평균
   - 아니면 `go`
   - 모델 크기를 모르면 VRAM 판정만 건너뜀(실행은 허용).
6. 화면: 실행 버튼 옆 점 하나(초록 go · 노랑 wait · 빨강 no)와 짧은 이유("VRAM 부족 · 12GB 필요", "대기 약 3분"). 판정 `no`여도 버튼은 활성(판정은 안내, 실패는 엔진이 정본).

## 화면(검수: `App/방장/설정/일반/자원`)

- 형식: 저장 공간 카드(`BStackedMeter`)와 같은 패턴. 순서 = 세션 → 엔진 → 진행 중 작업 → 사용량 표.
- 세션: 남은 시간 알약, 경고 시간 안이면 주의색, 끝나면 위험색.
- 엔진: 이름·GPU 이름, 오른쪽에 VRAM 남은 양(큰 숫자)과 전체, 아래 VRAM 사용 막대(남은 양 10% 미만이면 경고).
- 사실 한 줄: GPU 사용률(엔진 주소가 루프백일 때 `gpuUtil` 0..100 정수, 2초 캐시, 실패·명령 없음이면 생략) · 대기열 · 모델 폴더 디스크 남은 양. 엔진이 둘 이상이면 디스크는 별도 줄.
- 진행 중 작업: 진행 막대는 `running`일 때만.
- 사용량 표: 사람별·워크플로별 두 표(이름 · 실행 · GPU 시간 · 진행 중), 열 폭 공유, 숫자 오른쪽 정렬. GPU 시간은 60초 미만 초, 60분 미만 분, 이상은 시간·분. 두 표가 모두 비면 빈 상태 한 줄.

## 일꾼과 방 연결(`ADR-0041`)

- 일꾼(`HOST-006`, `role: 'worker'`)은 내 엔진과 같은 목록에 표시, 사실 줄 첫 항목 "일꾼 · 단계 분산 전용".
- 연결된 방(`SHARE-018`)의 GPU: `GET API.shareLinkResources`(방장 전용) → 상대 방 `GET API.linkResources`(서명 호출)를 그대로 전달. 한 줄 = `LinkResourceDto {gpu?, vram?, state, queue}`. 주소·엔진 id·토큰·일꾼 제외.
- 방별 사용량: 연결된 방이 내 GPU로 돌린 작업(`LinkRecord.jobs`)은 `users[]`에 `kind:'room'` 한 줄(이름 = 연결 이름). 맡긴 사람은 받은 방이 모름.

## 검증

- 시나리오: `apps/host/features/HOST-007.feature` · `apps/host/features/HOST-007-rooms.feature`
- 단위: `host_007_*`

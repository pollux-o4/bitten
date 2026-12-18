# HOST-006 · Colab GPU 일꾼

- 상태: draft · 상위: `PRD` 원격 · 방향: `ADR-0041` · 약관: `ADR-0040` · 단계 분산: RemoteWorker(외부 저장소)

별도 PC 없이 Colab GPU를 방장 방 하나의 자원으로 연결. Colab VM은 ComfyUI + RemoteWorker 토큰 관문만 실행, 방·갤러리·대기열은 방장 bitten에 유지.

## 계약

1. **노트북**: `deploy/colab/bitten-colab.ipynb`. RemoteWorker 저장소를 받고 `launcher` `LocalRuntime.serve(token)`으로 ComfyUI·토큰 관문·터널 기동(중복 구현 금지). bitten host·화면 빌드 없음.
   - 마지막 칸 출력: 일꾼 코드 한 줄(`bw1.` + base64url(JSON `{u, t, e}`), 형식 정본은 contracts `worker-code`)과 같은 코드의 QR, 안내 "내 bitten → 엔진 추가 → 일꾼 코드 붙여넣기".
   - 노트북 인코더(`worker_code`)와 contracts `parseWorkerCode`의 일치는 테스트로 고정.
2. **토큰**: Colab 보안 비밀 `RW_TOKEN`, 없으면 노트북이 새로 생성. 공개 터널 주소만으로는 접근 불가(관문이 `X-RW-Token` 비교).
3. **등록**: 방장이 엔진 추가에서 주소·토큰·세션 끝(`endsAt`)·역할 `worker`로 등록(`HOST-004` 주소 정책·응답 확인 그대로). 토큰은 저장만, 엔진 목록·상태 응답에 미포함. 일꾼 요청마다 `X-RW-Token` 첨부. 세션 끝은 엔진 등록부에 저장, 수정에서 빈 칸이면 저장본 유지.
4. **배정**: `worker` 엔진은 bitten 작업 배정 후보에서 제외. 단계 나누기(conditioning·diffusion 등)는 방장 엔진의 RemoteWorker 노드가 워크플로 그래프로 처리.
5. **표시**: 상태의 엔진 항목에 `role: 'worker'`·`endsAt`(있을 때만), 자원 화면에 일꾼 표시(`HOST-007`).
6. **세션 종료 알림**: 엔진별 `endsAt`이 정본. host 전체 `BITTEN_SESSION_ENDS_AT`(epoch ms)는 웹 전환 전까지 대체값: 있으면 `health.session {kind:'colab', endsAt}` 포함, 없거나 숫자가 아니면 생략. 남은 시간 계산은 `sessionLeft(endsAt, now)` 하나.
7. **일꾼 바인딩**: 일꾼 주소·토큰의 정본은 엔진 등록부. 워크플로 저장본의 RemoteWorker 노드 `server_url`에는 일꾼 엔진 id(또는 등록 주소)만 기록.
   - host가 엔진에 그래프를 제출하는 순간 domain `bindWorkers`가 `server_url`을 그 일꾼의 지금 주소로 교체(O(노드 수), 바뀐 칸 없으면 같은 그래프).
   - 토큰은 그래프에 미포함. 제약: RemoteWorker 노드에 토큰 입력이 없고 `server_url`은 userinfo·쿼리·경로 거부, 노드→토큰 관문 요청에 `X-RW-Token` 전달 수단 없음(RemoteWorker 쪽 변경 전까지 관문 뒤 일꾼은 노드에서 401).
   - 토큰 표 거울: host가 시작 시점과 엔진 등록·수정·삭제 직후 일꾼(`role: 'worker'`, 토큰 보유)의 `origin → token` JSON을 `BITTEN_RW_TOKENS_FILE` → `RW_TOKENS_FILE` → `~/.config/remoteworker/tokens.json` 경로에 권한 `0600` 원자적 쓰기로 동기화(내용 동일 시 생략).

## 검증

- 시나리오: `apps/host/features/HOST-006.feature`(일꾼 등록·토큰 비노출·배정 제외·세션 알림·일꾼 코드·바인딩)
- 단위: `host_006_*`(`apps/host/src/host-006.feature.test.ts` · domain `worker-binding.test.ts`)
- 실기: Colab GPU에서 노트북 실행 → 일꾼 주소로 `system_stats` 응답 확인(`GPU-001`)

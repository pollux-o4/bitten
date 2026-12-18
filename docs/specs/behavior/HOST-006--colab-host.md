# HOST-006 · Colab GPU 일꾼

- 상태: draft · 상위: `PRD` 원격 · 방향: `ADR-0041` · 약관: `ADR-0040` · 단계 분산: RemoteWorker(외부 저장소)

별도 PC 없이 Colab GPU를 방장 방 하나의 자원으로 연결. Colab VM은 ComfyUI + RemoteWorker 토큰 관문만 실행, 방·갤러리·대기열은 방장 bitten에 유지.

## 계약

1. **노트북**: `deploy/colab/bitten-colab.ipynb`. RemoteWorker 저장소를 받고 `launcher` `LocalRuntime.serve(token)`으로 ComfyUI·토큰 관문·터널 기동(중복 구현 금지). 결과는 일꾼 주소·토큰·세션 끝 시각 출력. bitten host·화면 빌드 없음.
2. **토큰**: Colab 보안 비밀 `RW_TOKEN`, 없으면 노트북이 새로 생성. 공개 터널 주소만으로는 접근 불가(관문이 `X-RW-Token` 비교).
3. **등록**: 방장이 엔진 추가에서 주소·토큰·역할 `worker`로 등록(`HOST-004` 주소 정책·응답 확인 그대로). 토큰은 저장만, 엔진 목록·상태 응답에 미포함. 일꾼 요청마다 `X-RW-Token` 첨부.
4. **배정**: `worker` 엔진은 bitten 작업 배정 후보에서 제외. 단계 나누기(conditioning·diffusion 등)는 방장 엔진의 RemoteWorker 노드가 워크플로 그래프로 처리.
5. **표시**: 상태의 엔진 항목에 `role: 'worker'`, 자원 화면에 일꾼 표시(`HOST-007`).
6. **세션 종료 알림**: `BITTEN_SESSION_ENDS_AT`(epoch ms)가 있으면 `health.session {kind:'colab', endsAt}` 포함, 없거나 숫자가 아니면 생략. 남은 시간 계산은 domain `sessionLeft(endsAt, now)` 하나. 일꾼별 세션 끝 표시는 미정.

## 검증

- 시나리오: `apps/host/features/HOST-006.feature`(일꾼 등록·토큰 비노출·배정 제외·세션 알림)
- 단위: `host_006_*`(`apps/host/src/host-006.feature.test.ts`)
- 실기: Colab GPU에서 노트북 실행 → 일꾼 주소로 `system_stats` 응답 확인(`GPU-001`)

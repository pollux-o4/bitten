# SHARE-017 · 참여자 사용 한도

- 상태: draft · 상위: `SHARE-001`(공개 워크플로·입력 칸 제한·내보내기는 거기가 정본) · 사용량: `HOST-007`

워크플로 단위 공개·허용 칸만 수정·잠시 멈추기·내보내기는 `SHARE-001`이 이미 보장한다. 이 명세는 그 위에 사람별 한도만 더한다.

## 계약

1. **한도 값**: `MemberRecord.quota {maxRuns?, maxGpuMin?, per?, until?}`. `maxRuns`는 실행 횟수 상한(1~100000), `maxGpuMin`은 GPU 분 상한(1~100000), `per:'day'`면 최근 24시간만 센다(시간대에 기대지 않는 굴러가는 창, 없으면 전체), `until`은 사용 기한(epoch ms). 모두 없으면 한도 없음.
2. **설정**: `PUT API.shareQuota {maxRuns?, until?}`(방장 전용, 엄격 스키마) → 204. 빈 객체는 한도 해제. 없는 참여자 `404`. 감사 기록 `quota`를 남긴다.
3. **판정**(domain `tallyQuota` → `quotaVerdict` 하나): `until`이 지났으면 `expired`, 창 안 `runs + 요청 수 > maxRuns`거나 창 안 GPU 분 `>= maxGpuMin`이면 `exhausted`, 아니면 `ok`. 세는 작업은 그 참여자의 작업 중 `failed`·`canceled`를 뺀 것(실패는 세지 않는다). 진행 중 작업의 GPU 시간은 지금까지로 센다.
4. **실행 거절**: 참여자 실행 요청에서 판정이 `expired`면 `410`, `exhausted`면 `429`(작업을 만들지 않음). 요청 `count`가 남은 횟수를 넘으면 남은 횟수까지만이 아니라 통째로 `429`.
5. **보이기**: `ShareMemberDto`에 `quota`·`runs`·`gpuMin`(창 안 값). 방장 사람 목록 행에 "12/20회 · 내일 23시까지"처럼 보인다. 참여자 화면에는 남은 횟수와 기한만.

## 검증

- 시나리오: `apps/host/features/SHARE-017.feature`
- 단위: `share_017_*`

# HOST-008 · 호스트 목록(나도 호스트, 너도 호스트)

- 상태: draft · 상위: `PRD` 원격 · 연결: `RELAY-001`(방 주소 `/r/<방 ID>/`) · 판정: `HOST-007` · 세션: `HOST-006` 7

한 기기에서 "내 PC", "내 Colab", "친구 Colab"을 나란히 보고 골라 열기. 호스트마다 화면 출처가 다를 수 있어(중계 방은 같은 출처, tailnet은 다른 출처) 목록은 기기 안에만 두고 전환은 그 주소로 이동.

## 계약

1. **목록 값**: web `localStorage` 키 `bitten.hosts` = `HostEntry[]` `{url, label, role: 'owner'|'member', kind: 'pc'|'colab', lastSeen, endsAt?}`. `url`은 그 호스트 화면의 시작 주소(중계 방이면 `<중계>/r/<방 ID>/`, 키 조각은 저장 안 함). 최대 20개, 같은 `url`은 하나.
2. **기록**: 지금 호스트의 `health`가 성공하면 그 항목을 추가·갱신(`kind`는 `health.session.kind`가 `colab`이면 colab, 아니면 pc, `endsAt`도 같이). 첫 이름은 역할·종류로 결정("내 PC", "내 Colab", 참여자면 초대한 호스트 이름).
3. **보이기**: 설정 위 호스트 바꾸기 시트. 항목마다 종류 아이콘(PC·Colab)과 그 모서리의 상태 점(지금 호스트는 `HOST-007` 판정, 나머지는 마지막 본 시각과 Colab이면 끝 시각이 지났는지로 회색/빨강) · 이름 · `종류 · 상태` 한 줄 · 이름 바꾸기 · 지우기. 지금 호스트는 체크 표시로 구분하고 지우기 불가, 지우기 자리는 비워 동작 열 정렬 유지.
4. **전환**: 항목을 누르면 그 `url`로 이동(같은 출처 중계 방은 같은 탭, 다른 출처는 같은 탭 이동). 저장된 쿠키·키는 각 출처·방이 가진 것을 그대로 사용.
5. **판정**: 목록 갱신·정렬은 web 순수 함수 `upsertHost(list, entry, now)`·`hostStatus(entry, now)` 하나씩(시간 복잡도 O(n), n ≤ 20).

## 검증

- 시나리오: `apps/web/features/HOST-008.feature`
- 단위: `host_008_*`

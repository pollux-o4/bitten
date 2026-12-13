# SHARE-002 · 믿음 수준별 접속 방식

- 상태: draft · 상위: `PRD` 함께 쓰기 · 근거: `ADR-0017` · 앱 안쪽 경계: `SHARE-001` · 기기 역할 축: `UI-008`

같은 tailnet에 사람을 들이면 그 사람이 이 PC의 모든 포트와 다른 기기에 닿는다. 초대 전에 "이 사람을 얼마나 믿는지" 하나만 묻고, 답에 맞는 Tailscale 쪽 준비를 안내한다. 화면에 tailnet·ACL·포트 같은 말을 쓰지 않는다.

## 믿음 수준(정본: `apps/web/src/lib/share-reach.ts` 표 `REACH`)

| 수준     | 화면 이름      | 초대 | 안내 단계                                          |
| -------- | -------------- | ---- | -------------------------------------------------- |
| self     | 나만 써요      | 없음 | 다른 기기 연결은 「앱 설치」 안내(`UI-008`)        |
| close    | 가족·믿는 지인 | 가능 | 이 PC만 기기 공유 → 초대 링크                      |
| stranger | 잘 모르는 사람 | 가능 | 이 PC만 기기 공유 → 접근 규칙 붙여넣기 → 초대 링크 |

1. 수준을 고르기 전에는 초대 링크를 만들 수 없다. `self`는 초대 단추를 숨긴다.
2. `stranger`의 접근 규칙은 실행 중에 이 PC의 tailnet 주소(`GET /api/remote`의 `ip`)로 만든다(`CFG-001`). 규칙은 공유받은 사람(`autogroup:shared`)에게 이 PC의 `443`(`tailscale serve`)만 열고, 내 계정 기기(`autogroup:member`)는 그대로 둔다.
3. 주소를 모르면(꺼짐·응답 없음) 규칙 대신 "Tailscale 연결 뒤 규칙 생성" 안내를 보인다.

## 보호 모드(게스트 노드, `ADR-0021`)

4. 게스트 전용 tailnet에 bitten 노드(`apps/guest-node`) 하나만 붙인다. 노드는 `443` 하나만 열고, `/api/` 중 참여자 경로(`API.shareJoin`·`MEMBER_API_PREFIX`)만 이 PC의 host로 중계한다(그 밖 `403`). `/api/` 밖은 참가자 화면 묶음(web `build:guest`)만 답한다: 시작 때 고정한 파일 표와 같은 경로만 `200`, 소스맵·방장 화면·그 밖 `404`. 노드 이름은 이 PC 이름(tailnet 규칙에 맞춤, 없으면 `bitten`)이라 친구 화면의 "○○님의 PC"가 다른 접속 방식과 같다. 화면은 CSP(같은 출처, `frame-ancestors 'none'`)·`nosniff`·`no-referrer`, 참여자 응답은 `no-store`(`ADR-0022`).
5. 노드는 손님이 보낸 주인 판정 머리글(`Tailscale-User-*`·`X-Forwarded-*`·`Forwarded`)을 버리고, 늘 실제 출발지로 `X-Forwarded-For`를 붙인다. host는 이 요청을 주인으로 보지 않는다(`SHARE-001` 13).
6. 인증 키(`BITTEN_GUEST_AUTHKEY`)·실행 파일(`BITTEN_GUEST_NODE_BIN`)·참가자 화면 묶음 폴더(`BITTEN_GUEST_WEB_DIR`)는 환경 변수(`CFG-001`). 하나라도 없으면 `unavailable`. 노드 상태 폴더는 데이터 폴더의 `guest-node/`.
7. 주인만 `API.shareGuestNode`로 켜고 끈다. 켜면 `starting`, 노드가 친구용 주소(표준 출력 `url https://…`)를 알리면 `on`+`url`. 상태 사례 정본: `apps/host/features/SHARE-002.feature`.
8. 「잘 모르는 사람」은 보호 모드가 준비됐으면(`unavailable` 아님) 보호 모드 단계로 안내하고 `on`일 때만 초대 링크를 만든다. 링크 주소는 친구용 주소. 준비 전이면 접근 규칙 단계로 가고 보호 모드 준비를 알린다. 믿음 수준·친구용 주소가 바뀌면 만든 링크를 버린다. 흐름 사례 정본: `apps/web/features/SHARE-002.feature`.
9. 단계 안내는 세로 체크리스트(`BStepList`, 상태 낱말은 `BStepper`와 같음). 지금 단계만 동작을 펼친다. 끝남은 확인된 사실(보호 모드 켜짐·링크 만듦)이나 본인 「완료」로만 표시하고, 뒤 단계가 끝나면 앞 단계도 끝남. 보호 모드 스위치는 끝난 뒤에도 남는다(되돌리기).

## 범위 밖

- Tailscale 관리 화면 자동 조작(OAuth)은 후속.

## 검증

- `SHARE-002.feature`(web Gherkin): 수준별 초대·규칙 여부, 규칙이 이 PC `443`만 공유자에게 여는지, 주소 없을 때 규칙 없음.
- `apps/guest-node/features/SHARE-002.feature` → Go 테스트 `share_002_guest_node_*`(가짜 host, Examples를 그대로 읽음), 접두 교차 검사 `share_002_guest_node_relay_matches_contracts`.
- Storybook `App/설정/함께 쓰기`: 수준 고르기 전·수준별 상태.

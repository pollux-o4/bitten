# SHARE-014 · 초대 한 장(기기 공유 링크 + 참여 링크)과 bitten 전용 포트

- 상태: draft · 상위: `PRD` 함께 쓰기 · 기대: `SHARE-002`(믿음 수준·단계) · 결정: `ADR-0030`

손님은 기기 공유를 받기 전에는 이 PC 주소에 닿지 못한다. 그래서 초대는 손님이 따라 할 순서대로 ① 이 PC 기기 공유 링크 ② bitten 참여 링크를 한 장에 담는다.

## 포트

1. bitten은 `tailscale serve`로 HTTPS 포트 하나만 연다. 기본 `41873`(contracts `SERVE_PORT_DEFAULT`), host 설정 `BITTEN_SERVE_PORT`(정수 1~65535, 아니면 기본값). `GET /api/remote`는 serve 설정에서 그 포트 항목을 찾아 `url`(443이 아니면 `:포트` 포함)과 `port`를 준다.
2. 「잘 모르는 사람」 접근 규칙은 `autogroup:shared`에게 `<이 PC ip>:<port>`만 연다(`SHARE-002` 2).

## 기기 공유 링크

3. 주인은 Tailscale 관리 화면에서 만든 이 PC 공유 링크를 붙여 넣는다. 판정은 contracts `deviceLink` 하나(web 입력·host `400`): 빈 값은 지움, `https://login.tailscale.com/…`만, 512자 이하.
4. `PUT /api/share/device-link {url}` → `204`. 주인만(참여자 `403`, 원격 손님 `401`). 저장값은 `GET /api/share`의 `deviceLink`.
5. 「이 PC 공유 링크」 단계는 링크 저장이라는 사실로 끝남 표시가 된다(`SHARE-002` 5). 저장 뒤에는 「다시 붙여넣기」로 지우고 단계를 다시 연다.

## 초대 한 장

6. 링크가 있으면 칸 두 개(① 이 PC 공유 받기 ② bitten 참여), 없으면 참여 칸 하나. 칸마다 QR·주소·복사. 「한 번에 복사」는 두 링크를 순서·번호와 함께 담는다.
7. QR은 테마와 무관하게 밝은 바탕·검은 모듈(카메라 인식).
8. 초대·기기 공유 링크·대여는 자기 host로 들어온 방장 화면에만 있다(참여자 묶음은 닿지 못함, depcruise `guest-no-owner`). 되돌려 초대: 참여자 설정에 「내 PC도 열기」 안내 칸만. 자기 PC의 bitten에서 초대를 만들어 방장에게 보내는 길을 안내한다. 관계는 각 PC가 따로 허락한다(한쪽 초대가 다른 쪽 권한을 만들지 않는다).

## 범위 밖

- Tailscale API로 공유 링크 생성·접근 규칙 쓰기(정책 덮어쓰기 방지 장치 미확인, `ADR-0030`).
- 되돌려 초대 자동화(참여자 화면에서 참여자 자신의 host PC에 초대를 바로 만들게 하기)와 PC 여러 대 전환.

## 검증

- host Vitest `share_014_*`(포트 선택·url·env, 링크 저장·지움·400·권한).
- web `SHARE-002.feature`의 `@SHARE-014` 사례(포트 규칙, 링크 저장 단계).
- e2e `share_002_settings_wired`: 잘못된 링크 잠김 → 저장 → 초대 QR 두 장 → 한 번에 복사 내용 → 참여자 설정의 「내 PC도 열기」.

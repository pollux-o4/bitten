# OPS-003 · 보호 모드(게스트 노드) 준비

- 대상: `SHARE-002` 보호 모드 · 근거: `ADR-0021` · 친구는 별도 게스트 tailnet에 들어와 bitten 노드 하나에만 닿는다.

## 비밀값 위치

| 값                     | 위치                                            |
| ---------------------- | ----------------------------------------------- |
| 게스트 tailnet 인증 키 | `.env`의 `BITTEN_GUEST_AUTHKEY`(`tskey-auth-…`) |
| 노드 실행 파일 경로    | `.env`의 `BITTEN_GUEST_NODE_BIN`                |
| 노드 상태              | 데이터 폴더 `guest-node/`(자동 생성)            |

## 최초 1회

1. 게스트 전용 Tailscale 계정을 새로 만든다(내 기기가 있는 계정과 다른 계정). 새 tailnet이 생긴다.
2. 그 tailnet 관리 화면 › DNS에서 MagicDNS와 HTTPS Certificates를 켠다(노드가 HTTPS 인증서를 받는다).
3. 관리 화면 › Settings › Keys › Generate auth key · 1회용(Reusable 끔)으로 만들고 `.env`에 적는다.
4. `cd apps/guest-node && mise exec -- go build -trimpath -o ~/.local/bin/bitten-guest-node .` 후 경로를 `.env`에 적는다.
5. host를 다시 켠다. 설정 › 함께 쓰기 › 「잘 모르는 사람」 › 보호 모드를 켠다. 상태가 「켜짐」이면 노드가 게스트 tailnet에 `bitten`으로 붙은 것이다.

## 친구 초대

1. 게스트 tailnet 관리 화면 › Users › Invite로 친구를 그 tailnet에 초대한다.
2. bitten 초대 링크의 주소 부분을 `https://bitten.<게스트 tailnet 이름>.ts.net`으로 바꿔 보낸다.

## 확인(친구 기기 또는 게스트 tailnet의 다른 기기)

- `https://bitten.<게스트 tailnet>.ts.net/api/settings` → `403`(참여자 경로 밖은 host에 닿지 않음).
- `…/api/member/me` → `401`(초대 전), 초대 링크로 들어온 뒤 → 이름 표시.
- 내 tailnet의 다른 기기·이 PC의 다른 포트는 게스트 tailnet에서 보이지 않는다.

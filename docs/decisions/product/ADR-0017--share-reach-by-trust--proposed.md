# 함께 쓰기 접속 방식 — 믿음 수준 하나로 Tailscale 준비를 고른다

- ID: `ADR-0017` · 상태: proposed · 관심사: 함께 쓰기 네트워크 경계 · 확장: `ADR-0016`(앱 안 경계) · 계약: `SHARE-002`

## 맥락

- `ADR-0016`은 bitten host 안의 경계만 다룬다. 같은 tailnet에 초대된 사람은 host를 거치지 않고 이 PC의 다른 포트(ComfyUI 직접 API·SSH)와 같은 tailnet의 다른 기기에 닿는다. Tailscale 기본 접근 규칙이 전체 허용이기 때문이다.
- 일반 사용자에게 tailnet·ACL 설정을 요구하면 대부분 건너뛴다. 위험한 길이 가장 쉬운 길이 되면 안 된다.

## 결정

- 초대 전에 믿음 수준 하나(`self`·`close`·`stranger`)만 묻고, 수준별 준비를 표 하나(`REACH`)에서 정한다(Strategy 표, SSoT).
- 사람은 같은 tailnet 멤버로 초대하지 않고, 이 PC만 "기기 공유"로 준다. 다른 기기는 보이지 않는다.
- `stranger`는 공유받은 사람에게 이 PC의 `443`만 여는 접근 규칙을 앱이 만들어 복사하게 한다. 이 PC의 다른 포트도 닫힌다.

## 대안

- 같은 tailnet 멤버 초대: 이 PC 전체 포트·다른 기기 노출 → 기각.
- 별도 Tailscale 계정으로 PC 전환: 내 tailnet 연결이 끊기고 PC 포트는 그대로 노출 → 기각.
- 게스트 tailnet + bitten 전용 노드(tsnet 사이드카): 기기 공유는 공유받은 계정이 이 PC 하나에만 닿고 접근 규칙으로 `443`만 남으므로 경계가 같다. 별도 계정·1회용 키·Go 런타임·참가자 화면 별도 배포 부담만 더함 → 기각(2026-12-14).

## 확인 필요

- 접근 규칙 문법(`autogroup:shared`·`autogroup:member`)은 Tailscale 공식 문서 기준으로 출시 전 실제 tailnet에서 확인.

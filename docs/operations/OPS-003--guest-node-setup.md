# OPS-003 · 보호 모드(게스트 노드) 준비

- 대상: `SHARE-002` 보호 모드 · 근거: `ADR-0021` · 친구는 별도 게스트 tailnet에 들어와 bitten 노드 하나에만 닿는다.
- 인증 키는 `.env`의 `BITTEN_GUEST_AUTHKEY`에 둔다. 노드 상태는 데이터 폴더의 `guest-node/`에 저장된다.

## 최초 1회

1. 게스트 전용 Tailscale 계정을 새로 만든다. 게스트 tailnet의 DNS 관리 화면에서 MagicDNS와 HTTPS Certificates를 켠다.
2. Settings › Keys에서 Reusable을 끈 1회용 키를 만들어 `.env`에 적는다.
3. `mise exec -- pnpm --filter @bitten/web build:guest`로 참가자 화면 묶음을 만들고, 결과 폴더(`apps/web/dist/guest`)의 절대 경로를 `.env`의 `BITTEN_GUEST_WEB_DIR`에 적는다. 화면을 고친 뒤에는 다시 만들고 보호 모드를 껐다 켠다.
4. `mise exec -- pnpm guest:node build`로 실행 파일을 만든다. 출력된 `BITTEN_GUEST_NODE_BIN`을 `.env`에 적는다. 기본 경로는 `~/.local/bin/bitten-guest-node`이고 출력 경로를 인수로 지정할 수 있다.
5. host를 다시 켠 뒤 설정 › 함께 쓰기 › 「잘 모르는 사람」에서 보호 모드를 켠다. CLI에서는 `pnpm guest:node enable http://127.0.0.1:<host 포트>`를 실행한다. 명령 성공은 host가 시작 요청을 받았다는 뜻이다. 아래 확인으로 실제 접속을 검증한다.

## 친구 초대 및 확인

1. 게스트 tailnet의 Users › Invite에서 친구를 초대한다.
2. 게스트 기기에서 `pnpm guest:node smoke https://<이 PC 이름>.<게스트 tailnet 이름>.ts.net`을 실행한다. `/api/settings`는 `403`, 인증 전 `/api/member/me`는 `401`이어야 한다.
3. 참여자 세션이 생긴 뒤 `/api/member/me`에서 이름이 표시되는지, 내 tailnet의 다른 기기와 이 PC의 다른 포트가 보이지 않는지 확인한다.
4. 게스트 기기 브라우저로 초대 링크를 열면 참가자 화면(이름 입력)이 뜨는지 확인한다.

- 로컬 반복 검증은 `pnpm check:go`에서 실제 host와 임시 TLS 중계를 연결해 초대 전후 응답과 설정 차단을 확인한다.

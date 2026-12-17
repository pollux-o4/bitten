# M2 소유자 모바일 원격 페어링·Tailscale VPN 검증

- 목표: 소유자 기기가 Tailscale HTTPS 원격 접속 시 초대 링크 만료 게이트에 막히지 않도록 원클릭 기기 페어링과 독립 VPN 터널 E2E 검증 확보
- 선행: m1-offline-reconnect
- 근거: Tailscale serve HTTPS 원격 응답 및 PWA 렌더링은 정상이나 비로컬 접속 시 초대 게이트 즉시 차단 및 에뮬레이터 Tailscale VPN 미연결 한계 확인
- 계약: SHARE-001 · CFG-001
- 검사: SHARE-001, remote_owner_pairing_passkey, remote_tailscale_vpn_e2e
- 리팩토링: apps/host 원격 인증 미들웨어 · 소유자 기기 토큰과 게스트 초대 게이트 경계 분리

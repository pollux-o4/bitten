# M1 원격 중계 터널 출시

- 목표: Tailscale 설치 없이 원클릭 원격 접속을 제공하는 중계 터널 계약 구현 및 배포 준비
- 근거: 모바일 원격 접속의 핵심 유료 가치인 설정 없는 중계 터널 구현·배포 필요
- 계약: RELAY-001
- 검사: relay_001_tunnel, relay_001_launch_flow
- 승인: 중계 서버 배포 승인 대기
- 리팩토링: apps/relay·packages/domain 터널 클라이언트 · 재연결·인증 토큰 갱신 경계 분리

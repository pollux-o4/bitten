# m1 · Tailscale 원격 접속 + PWA 설치

- 목표: `goal-remote-access` · 선행: `goal-comfy-shell/m1`
- 검사: ui_008, host_001_tailnet_only

## 범위

- host는 127.0.0.1에만 바인딩, `tailscale serve`로 tailnet HTTPS 노출(funnel 금지)
- PWA manifest·service worker, 휴대폰 홈 화면 설치
- 기기 페어링(QR) 또는 tailnet 신원 기반 접근 제어

## 완료 조건

- 휴대폰(tailnet)에서 HTTPS 접속·PWA 설치·생성 요청 성공(스크린샷)
- 비-tailnet 주소에서 접근 불가 확인

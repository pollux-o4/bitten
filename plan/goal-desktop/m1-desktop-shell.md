# m1 · 설치형 앱 껍데기

- 목표: `goal-desktop` · 선행: 없음 · 근거: `PRD` 제품 원칙 「앱 하나로 끝」
- 검사: desk_001_starts_host, desk_001_stops_host_on_quit, desk_001_reports_host_crash, desk_001_comfy_found_or_guided

## 범위

- Tauri 앱 하나가 host를 자식 프로세스로 띄우고 웹 화면(`apps/web`)을 창에 연다. 사용자는 터미널을 열지 않는다.
- ComfyUI가 이미 있으면 주소를 찾아 연결(`HOST-004`), 없으면 공식 설치 안내로 보낸다(설치 자동화는 m2).
- 연결 끊김 문구에서 "데몬 실행" 같은 개발 용어 제거: 앱이 host를 다시 띄우는 「다시 시작」 버튼으로.

## 완료 조건

- 검사 줄의 테스트 통과(가짜 host 프로세스로 시작·종료·충돌 감지).
- 새 패키지(Tauri CLI·Rust 도구)는 설치 전 승인.

# m2 · 자동 업데이트·롤백

- 목표: `goal-desktop` · 선행: `m1` · 배포처: GitHub Releases(창업자 결정)
- 검사: desk_002_rejects_unsigned_update, desk_002_rolls_back_on_failed_start, desk_002_keeps_user_data

## 범위

- Tauri updater: GitHub Releases의 `latest.json` + 서명된 설치 파일. 서명 개인키는 `.env`(커밋 금지), 공개키는 앱에.
- 새 버전이 시작에 실패하면 이전 버전으로 되돌리고 데이터(`data/`)는 그대로.
- 릴리스 올리기는 외부 공개라 매번 승인.

## 완료 조건

- 검사 줄의 테스트 통과(로컬 가짜 릴리스 서버). 실제 Releases 업로드는 승인 후 1회.

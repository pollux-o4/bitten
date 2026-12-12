# m2 · 자동 업데이트·롤백

- 목표: `goal-desktop` · 선행: `m1`
- 검사: desk_002_rejects_unsigned_update, desk_002_rolls_back_on_failed_start, desk_002_keeps_user_data
- 근거: 배포처 GitHub Releases, 서명 개인키는 `.env`에만 · 계약: 신규 `DESK-002`(착수 시 테스트와 함께)
- 승인: 실제 Releases 업로드(매번)

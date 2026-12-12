# m4 · 첫 연결 화면 다듬기

- 목표: `goal-onboarding` · 선행: 없음(host 쪽 `HOST-004` 등록 확인은 완료) · 계약: `HOST-004` `CFG-001`
- 검사: host_004

## 범위

1. **오류는 그 동작 자리에:** 전역 `state.error`를 엔진 칸에 섞어 보이지 않는다. 찾은 서버 연결·주소로 연결·삭제가 각자 실패 문구를 갖는다(삭제 실패가 지금은 조용히 지나간다).
2. **host 문구 그대로:** 주소 정책(400)·연결 확인(422) 문구를 주소 입력 폼에 보인다. 연결 확인은 최대 몇 초 걸리므로 버튼에 진행 상태를 둔다.
3. **상태 경합:** host 전환·엔진 변경 중에 이전 `refresh()` 결과가 새 상태를 덮지 않게 세대 표식으로 버린다.
4. **e2e는 실제 host로:** 화면 흐름 테스트가 등록 요청을 가로채지 않는다. 성공 경로는 e2e용 가짜 ComfyUI(최소 `/system_stats`·`/queue`)를 별도 포트로 띄워 쓰고, 테스트 끝에 엔진을 지운다.

## 완료 조건

- Playwright 데스크톱·모바일: `host_004_address_form_shows_host_error`(400·422 문구), `host_004_remove_failure_shown`, `host_004_found_server_connects_real_host` 통과
- Vitest: `host_switch_discards_stale_refresh`(store 단위, 가짜 api)
- `git grep -n "state.error" -- apps/web/src/views/SettingsView.vue` 결과 0줄
- `pnpm check` 통과

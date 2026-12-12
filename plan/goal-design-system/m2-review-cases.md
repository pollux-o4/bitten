# m2 · 검수 케이스(App) 채우기

- 목표: `goal-design-system` · 선행: `m1-storybook-tree`
- 검사: ui_001_app_review, ui_001_every_app_group_has_error_story

## 범위

- 화면을 구현할 때마다 `App/<기능>`에 사용자 상황별 스토리 추가: 생성(GEN) · 편집(EDIT) · 갤러리(GAL) · 호스트(HOST)
- 상황 축: 처음/빈 상태 · 진행 중 · 오류·복구 · 극한값(많은 결과, 긴 프롬프트) · 좁은 화면 375

## 완료 조건

- `App` 아래 기능 그룹마다 오류·빈 상태 스토리가 1개 이상, `ui_001_*` 통과
- Storybook 사이드바에서 `review` 태그 필터로 `App`만 보이는 것을 스크린샷으로 확인

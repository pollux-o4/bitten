# m1 · 공식 템플릿에서 첫 생성까지

- 목표: `goal-onboarding` · 선행: `ADR-0005` 승인 · 계약: `CFG-001` `HOST-004`
- 검사: wf_002_official, wf_002_no_builtin_recipes

## 범위

- 홈 생성 = 기본 생성 워크플로(커스텀) 실행. 기본이 없으면 "워크플로 고르기" 안내
- 엔진 공식 템플릿 목록(로컬 실행·텍스트→이미지) 보여 주기 → 고르면 엔진 `workflows/`에 저장 → 기본으로 지정
- 템플릿 경로 실패 시 "ComfyUI에서 워크플로 열기"로 물러남
- 이 PC 레시피를 워크플로로 내보내 커스텀 승격(이전), 그 뒤 내장 레시피·`/api/models`·`/api/tasks` 제거

## 완료 조건

- `pnpm e2e` 통과: 기본 워크플로 없음 안내 → 템플릿 선택 → 생성 버튼 활성(가짜 엔진에 템플릿 목록 추가)
- `pnpm device-neutral` 통과 상태에서 `git grep -nE "int8_convrot|classified/" -- apps packages` 결과 0줄
- `pnpm check` 통과

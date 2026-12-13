# LIC-003 · Pro 기능 목록(함께 쓰기 포함)

- 상태: draft · 상위: `LIC-002` 잠금 · 등급: `LIC-001`

## 목록

1. Pro 기능 정본은 domain `PRO_FEATURES`: 엔진 2개 이상 `multiEngine`, MCP `mcp`, 함께 쓰기 `share`. 잠금 규칙은 `LIC-002` 그대로(체험 = Pro, 페이월 `off`면 잠금 없음).
2. `share`가 잠기면 막는 것은 새 초대 만들기(`POST /api/share/invites`) 하나: `402 plan.proRequired`.
3. 이미 들어온 참여자·계정·봉인본은 잠그지 않는다. 방 열기·로그인·생성·나가기는 그대로 된다(`LIC-002` 3: 만든 것은 잠그지 않음).

## 화면(검수: `App/설정/함께 쓰기`)

- 잠겼을 때 「초대 만들기」 대신 "Pro에서 초대할 수 있어요" 안내와 「Pro 켜기」.

## 검증

- `LIC-003.feature`(host Gherkin): 목록에 `share`, 잠긴 등급의 초대 `402`, 기존 참여자 로그인·생성 유지. 앱 흐름 연결은 `lic_003_invite`.

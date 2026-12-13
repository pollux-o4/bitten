# LIC-003 · Pro 기능 목록(함께 쓰기 포함)

- 상태: draft · 상위: `LIC-002` 잠금 · 등급: `LIC-001`

## 목록

1. Pro 기능 정본은 domain `PRO_FEATURES`: 엔진 2개 이상 `multiEngine`, MCP `mcp`, 함께 쓰기 `share`. 잠금 규칙은 `LIC-002` 그대로(체험 = Pro, 페이월 `off`면 잠금 없음).
2. `share`가 잠기면 실행을 막는다(`LIC-002` 3): 새 초대 만들기(`POST /api/share/invites`)와 참여자의 새 생성(`POST /api/member/runs`)이 `402 plan.proRequired`.
3. 데이터는 잠그지 않는다: 참여자 로그인·내 결과 보기·받기·나가기, 방장의 내보내기·그림도 지우기는 그대로 된다. 참여자 화면은 "방장의 Pro가 끝나 지금은 만들 수 없어요"를 보인다.

## 화면(검수: `App/설정/방`)

- 잠겼을 때 「초대 만들기」 대신 "Pro에서 초대할 수 있어요" 안내와 「Pro 켜기」.

## 검증

- `LIC-003.feature`(host Gherkin): 목록에 `share`, 잠긴 등급의 초대 `402`. 앱 흐름 연결은 `lic_003_invite`(초대·참여자 생성 402, 참여자 결과 조회 200).

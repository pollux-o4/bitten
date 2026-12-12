# REP-001 · 동의 기반 오류 보고

- 상태: draft · 상위: `PRD` Local-First

1. 기본은 묻지 않음(`unasked`). `granted`일 때만 보낸다. 동의 전 오류는 쌓아 두지 않는다(나중에 동의해도 보내지 않음).
2. 보내는 것은 `{code, version, at}`뿐. 메시지 원문·프롬프트·경로·스택은 보내지 않는다.
3. 같은 `code`는 실행 중 한 번만 보낸다(폭주 방지).
4. 보내기 실패는 앱 동작을 막지 않는다(삼킴).

## 검증

- `apps/host/features/REP-001.feature`(host Gherkin): 동의 전 전송 0건, 보낸 내용의 필드 한정, 중복 1회, 실패 삼킴.

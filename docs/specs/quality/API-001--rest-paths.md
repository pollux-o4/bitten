# API-001 · 자원 중심 HTTP 경로

- 상태: draft · 정본: 경로 `packages/contracts/src/paths.ts`(`API`), 판정 `scripts/quality/rules/rest.ts`

## 규칙

1. 경로는 `/api/`로 시작한다. 예외는 외부 프로토콜이 이름을 정한 경로뿐이다(`/mcp`).
2. 조각은 자원 이름(소문자·숫자·하이픈, 파일 이름이면 확장자 허용) 또는 매개변수 `:이름`이다. 어기면 바로 실패한다.
3. 조각에 동사를 쓰지 않는다. 동작은 메서드와 자원으로 나타낸다.
   - 만들기 `POST /자원들` → `201` + 만든 것, 바꾸기 `PUT`·`PATCH` → `200`/`204`, 지우기 `DELETE` → `204`, 읽기 `GET` → `200`
   - 동작이 곧 기록이면 명사 자원으로 만든다(예: 들어가기 → `POST /sessions`, 작업 취소 → `POST /jobs/:id/cancellations`)
4. 기존 동사 조각은 래칫 `rest.verbSegments`로 묶는다. 새로 늘리면 실패하고, 줄이면 상한을 낮춘다(`--update`).

## 검증

- `API-001.feature`(품질 Gherkin): 동사 조각·모양 위반·예외 경로 판정.
- `pnpm quality rest`: 계약의 `API` 전체를 재고 상한과 비교한다.

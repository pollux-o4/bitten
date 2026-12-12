# m1 · 화면 문구 SSoT

- 목표: `goal-copy` · 선행: 없음 · 계약: 신규 `UI-005`(문구 정본)
- 검사: ui_005

## 범위

- 앱에 보이는 문구를 사전 한 곳에 모으고 화면은 키로만 가져다 쓴다
- 문구 작성 담당: hydrogen middle(초안·톤). bitten은 키·자리만 정한다
- 기존 하드코딩 문구는 래칫으로 묶고 화면을 손볼 때마다 옮긴다(보이스카우트)

## 설계

- **위치(의존 방향 `web → contracts ← host` 준수)**
  - `packages/contracts`: 오류 코드 목록과 코드별 인자 스키마(`{ code: 'asset.notFound', params: { id } }`). 문구 없음.
  - `packages/ui`: 한국어 사전(`as const`)과 `t(key, params)`. 문구의 정본은 여기 하나.
- **host 오류**: `HttpError`에 `code`·`params`를 싣고 평문 메시지는 로그용으로만. web은 `Record<ErrorCode, CopyKey>` 정적 매핑으로 바꾼다(동적 키 조합 금지 → 미사용 검사 오탐 없음).
- **타입**: 키는 사전에서 파생(`keyof`), 자리표시자(`{count}`)는 템플릿 리터럴 타입으로 인자 이름까지 파생해 빠진 인자를 컴파일 오류로. 조회 O(1), 런타임 i18n 라이브러리는 들이지 않는다.
- **키 규칙**: `<화면>.<요소>.<상태>` (예: `gallery.delete.confirm`).

## 완료 조건

- tsc: 없는 키·빠진 인자 컴파일 실패, 모든 `ErrorCode`가 매핑에 있음(누락 시 실패)
- 정적 검사(래칫): `apps/web`·`packages/ui`의 `.vue`·`.ts` 하드코딩 한글 문구 수 ≤ 상한, 새 파일은 0. host의 사용자 노출 평문은 별도 상한
- Vitest: 사전의 모든 키가 코드에서 참조됨

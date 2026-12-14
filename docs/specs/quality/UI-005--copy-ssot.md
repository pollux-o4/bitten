# UI-005 · 화면 문구 SSoT

- 상태: active

## 위치 (의존 방향 `web → contracts ← host`)

- `packages/contracts`: 오류 코드 목록(`ErrorCode`)과 코드별 인자 스키마. 화면 문구 없음.
- `packages/ui/src/copy/ko.ts`: 한국어 사전(`as const`) — 모든 UI 문구의 정본.
- `packages/ui/src/copy/t.ts`: `t(key, params)` 조회 함수. 사전에서 키와 자리표시자(`{name}`) 인자 타입을 파생해 없는 키·빠진 인자를 컴파일 오류로 차단한다.

## 키 규칙

- 형식: `<화면>.<요소>.<상태>` (예: `gallery.delete.confirm`, `error.asset.notFound`).
- 각 세그먼트는 영문 소문자로 시작하는 camelCase(`^[a-z][a-zA-Z0-9]*$`).

## 어조

- 화면 문구는 명사형으로 끝낸다(`저장됨`·`연결 필요`·`이미지 없음`). 번역체 서술 어미(`~해요`·`~합니다`)는 쓰지 않고, 여러 정보는 가운뎃점(·)으로 잇는다.
- 예외: 묻는 확인 문구는 물음표로 끝낸다(`지울까요?`).
- 이름 뒤 조사는 두 꼴로 적는다(`{name}(으)로`·`을(를)`·`이(가)`·`은(는)`·`과(와)`·`(이)라`). `t`가 값의 읽는 소리 받침으로 하나를 고른다. 자리표시자가 없는 곳에서는 조사를 직접 고른다.
- 개발 용어는 화면 말로 바꾼다(`빌드`→`개발용 앱` 등, 표는 `copy/rules.ts` `PLAIN_WORDS`).
- 칸 아래에는 형식·할 일만 둔다. 묻지 않은 안심 꼬리말(`~보내지 않음`)은 쓰지 않고, 공개 범위는 긍정형(`~만 전송`)으로 적는다.
- 검사: 규칙 표 `copy/rules.ts` `COPY_RULES`(어미·조사 표시·개발 용어·안심 꼬리말)를 `UI-005.feature`가 사전 전체에 돌린다. 하드코딩 문구는 래칫으로 줄이며 사전으로 옮길 때 이 규칙을 따른다.

## 오류 코드 흐름

1. `apps/host`는 `new HttpError(status, logMessage, code, params)`로 오류 코드와 인자를 전달한다. 평문 메시지는 로그용으로만 사용한다.
2. 키가 실행 중에 정해지는 조회는 `tKey`로 한다(사전 `ko[...]` 직접 조회 금지, 화면 언어를 따르게). `apps/web/src/lib/errors.ts`는 `Record<ErrorCode, CopyKey>` 정적 매핑으로 모든 `ErrorCode`를 사전 키에 연결한다(누락 시 `tsc` 실패). 동적 키 조합은 금지한다.

## 정적 검사·래칫

- `pnpm copy`(`scripts/quality/rules/copy.ts`, 상한 `scripts/quality/ratchet.json`):
  - `maxHangulLiterals`: `apps/web/src`, `packages/ui/src`(단 `copy/`·테스트·스토리 제외)의 하드코딩 한글 문구 상한. 보이스카우트로 점진 축소하고 `--update`로 기록한다.
  - `maxHostPlainHttpErrors`: `apps/host/src`의 `code` 없는 `new HttpError(...)` 호출 수 상한.
- Vitest(`packages/ui/src/copy/copy.test.ts`): 사전의 모든 키가 `apps/web/src`·`packages/ui/src`에서 참조되는지 검사한다.

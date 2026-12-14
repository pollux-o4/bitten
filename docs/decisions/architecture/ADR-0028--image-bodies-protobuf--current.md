# ADR-0028: 그림 바이트가 지나는 요청 본문은 protobuf

- 상태: 승인됨

## 결정

- 그림 바이트를 싣는 요청 본문은 JSON+base64 대신 protobuf(`application/x-protobuf`)로 보낸다. 대상: 공용 갤러리 올리기(`SHARE-006`), 도우미 대화(`ASSIST-001`·`ASSIST-002`).
- 정본은 `packages/contracts/proto/bitten/v1/*.proto`. TS 코드는 `@bufbuild/protoc-gen-es`가 `packages/contracts/src/gen/`에 만들고 손대지 않는다(`pnpm --filter @bitten/contracts gen`).
- 인코딩·디코딩은 `@bitten/contracts`의 wire 코덱 한 곳에서만 한다. 디코딩 뒤에는 기존처럼 valibot DTO로 검증한다(상한·동의·그림 수).
- 그 밖의 본문과 응답(SSE 포함)은 JSON 유지. 저장소(SQLite) 안 base64url, 서명·키·토큰의 base64url, 외부 LLM 서버로 보내는 data URL은 범위 밖.

## 이유

- base64는 본문을 4/3배로 키우고 문자열 정규식 검사·디코딩 사본이 생긴다. 그림 20MiB 기준 본문 약 27MiB → 20MiB.
- 그림과 메타데이터를 한 요청에 묶어야 해서 raw 바이너리보다 스키마 있는 바이너리가 맞다.

## 검증

- `SHARE-006`·`ASSIST-002` 테스트가 protobuf 본문으로 통과하고, 위 대상 경로에서 `base64` 문자열이 계약·웹·host에 남지 않는다.

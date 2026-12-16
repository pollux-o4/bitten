# ASSIST-003 · AI 도우미 연결 관리

`ASSIST-001`의 "서버 하나"를 **연결 목록 + 쓰는 연결 하나**로 넓힌다. 여러 LLM 서버(로컬 Ollama·원격 PC·클라우드)를 저장해 두고 골라 갈아끼운다. 대화·켜기 관문·키 비노출 규칙은 `ASSIST-001` 그대로.

## 모델

- 연결(`AssistLink`): `id` · `name`(비면 주소의 호스트, 규칙은 contracts `assistLinkName` 하나) · `url` · `key?` · `model?`. 응답에는 키 대신 `keyHint`(끝 4자, 12자 미만 키는 끝자리 없이 `••••`만, 규칙은 contracts `assistKeyHint` 하나). 있으면 키가 저장된 것.
- 설정: `enabled` · `activeId?`(쓰는 연결) · `links[]`(만든 순서).
- 저장: 연결은 `assistLinks` 모음, 설정은 `assist` 모음 `default` 한 벌. 옛 한 벌(`assist.default`에 `url`)은 처음 읽을 때 연결 하나로 옮기고 쓰는 연결로 둔다.

## 동작(CRUD)

| 동작        | API                                         | 규칙                                                                                                                                                             |
| ----------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 목록        | `GET /api/assist`                           | `{ enabled, activeId?, links }`                                                                                                                                  |
| 추가        | `POST /api/assist/links`                    | 저장 전 연결 확인(실패 409: 닿지 않음 `assist.unreachable` · 401/403 `assist.keyRejected` · 목록 형식 아님 `assist.notCompatible`). 첫 연결이면 쓰는 연결이 된다 |
| 고치기      | `PATCH /api/assist/links/:id`               | 주소·키가 바뀌면 다시 확인. key: 문자열=교체 · null=삭제 · 없음=유지. 없는 id는 404 `assist.linkNotFound`                                                        |
| 지우기      | `DELETE /api/assist/links/:id`              | 쓰는 연결이면 `activeId`를 비우고 끈다                                                                                                                           |
| 고르기·켜기 | `PUT /api/assist` `{ activeId?, enabled? }` | 없는 id는 404 `assist.linkNotFound`. 켜진 채 바꾸거나 켜면 그 연결을 다시 확인(실패 409). 쓰는 연결 없이 켜기는 409                                              |

- 확인(`POST /api/assist/probes`)은 저장하지 않는다. `linkId`를 주고 키를 비우면 그 연결의 저장된 키를 쓴다.
- 대화는 쓰는 연결로만 간다. 없거나 꺼졌으면 409 `assist.disabled`.

## 화면

- 설정 › AI 도우미: 머리(Grub·상태·스위치) → 연결 목록(행: 이름 · 주소·모델 · 쓰는 중 표시 · 고치기 · 지우기) → `연결 추가`.
- 행을 누르면 그 연결로 바꾼다. 고치기·추가는 같은 폼(주소 → 키 → 연결 확인 → 모델)을 쓴다.
- 모델 칸: 추가는 연결 확인 뒤에 열린다. 고치기는 폼을 열 때 저장된 모델을 바로 보이고, 저장된 키로 목록을 받아 고르게 한다(현재 값 표시·인지 우선, 숨은 기능 없음). 목록을 못 받으면 저장된 모델만 보인다. 고른 모델은 바로 저장한다.
- 모델 고르기 규칙(`modelChoice`): 저장된 모델이 목록에 있으면 유지, 없으면 첫 모델. 고를 것이 둘 이상일 때만 선택 칸을 연다.
- 키 칸: 저장된 키는 다시 보이지 않고 `keyHint`를 자리 글로 보인다(업계 관례: 키는 만들 때 한 번만 보임). 눈 단추는 새로 입력한 키만 보인다.
- 지우기는 되돌릴 수 없으므로 한 번 더 묻는다.
- 화면 규칙의 정본은 `assistLinkRows`, 폼은 `AssistLinkForm` 하나가 추가·고치기를 맡는다.
- 사례: host `apps/host/features/ASSIST-003.feature` · web `apps/web/features/ASSIST-003.feature`.

## 확장점

- 서버 종류는 `LlmPort` 어댑터(`ASSIST-001`)로 늘린다. 연결 모델은 종류를 모르므로 새 어댑터가 와도 CRUD는 바뀌지 않는다.

## 검증

- Gherkin 사례 두 벌(위) + `assist_003_routes`(HTTP 연결).

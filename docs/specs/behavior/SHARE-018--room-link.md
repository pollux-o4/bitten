# SHARE-018 · 방 연결(방 사이 신원·위임 작업 봉인·한도)

- 상태: active · 상위: `PRD` 함께 쓰기 · 방향: `ADR-0041` · 위협: `ADR-0016` 방 연결 절 · 앱 안쪽 경계: `SHARE-001` · 봉인: `SHARE-008` · 한도: `SHARE-017` · 전송: `RELAY-001` · 대기열·취소: `JOB-005` · 일꾼: `HOST-006`

두 방장의 승인으로 방 두 개를 잇고, 상대 방이 연결에 공개한 워크플로를 상대 방 GPU로 실행. 결과는 봉인본으로 맡긴 방에 회수. 방은 늘 켜진 기기(PC)에만 존재, 휴대폰은 자기 방 화면(`RELAY-001`)으로만 사용.

- 용어: 맡긴 방 = 작업을 보낸 방(A), 받은 방 = 실행한 방(B). 연결은 대칭이라 한 연결에서 양쪽 모두 맡긴 방이 될 수 있음.
- 원칙: 연결은 전송로일 뿐 권한 확장 아님. 받은 방이 맡긴 방에 여는 것은 `SHARE-001` 참여자보다 좁음(공개 워크플로의 바꿀 값만, 결과는 봉인본만).

## 방 사이 신원(방 키·연결 코드·키 고정)

1. **방 키**: 방마다 서명 키쌍 하나(ECDSA P-256, SHA-256). 연결 기능을 처음 켤 때 host가 생성, 개인키는 데이터 폴더 `room-key.json`(0600)에만 보관. 화면·API·로그·백업 내보내기에 개인키 미포함. 봉인 키(`SHARE-008`)·중계 키(`RELAY-001` 9)와 별개 값.
2. **지문**: `fingerprint` = base64url(SHA-256(방 공개키 SPKI DER)), 43자. 방 사이 식별자는 지문 하나(서로 다른 로컬 id를 맞추지 않음).
3. **연결 코드**: 방장 기기(이 PC 또는 `SHARE-016` 방장 기기)에서만 발급, 원격 참여자 `403`. 형식 `bl1.` + base64url(JSON `{n, f, s, x, e}`) — 방 이름 `n`(1~32자), 발급한 방 지문 `f`, 1회용 비밀 `s`(32바이트 무작위), 만료 `x`(epoch ms), 도달 주소 `e`(14). 저장은 `s`의 SHA-256만(평문 저장·로그 금지). 수명 10분~24시간(기본 1시간), 1회용. 코드 전달은 방장끼리 사적인 경로(메신저 등), bitten 밖.
4. **요청 서명**: 연결 요청과 그 응답은 각 방 키로 서명. 서명 대상은 정렬 키 JSON(`canonicalJson`) 직렬화한 요청 본문 + 상대 지문(대상 방 묶기, 다른 방으로 재사용 불가).
5. **키 고정**: 요청한 방(B)은 응답의 방 공개키 지문이 코드의 `f`와 다르면 즉시 중단(`link.keyMismatch`). 받은 방(A)은 1회용 비밀 `s`를 낸 요청의 방 공개키를 고정. 이후 모든 방 사이 호출은 고정한 키로만 검증. 키 교체 기능 없음, 다른 키로 온 요청은 `401 link.keyMismatch` + 그 연결을 `broken`으로 바꾸고 방장에게 알림. 복구는 새 연결 코드로 다시 맺기뿐(조용한 키 교체 금지).
6. **안전 번호**: 두 지문을 사전순 연결한 값의 SHA-256 앞 100비트 → 숫자 30자리(5자리 6묶음). 양쪽 승인 화면에 같은 값 표시, 전화·대면 대조는 선택. 코드가 엿보였을 때의 사칭을 사람이 잡는 수단.
7. **방 사이 호출 서명**: 연결 뒤 모든 `/api/link/*` 호출에 머리 4개 — `x-bitten-room`(보낸 방 지문), `x-bitten-ts`(epoch ms), `x-bitten-nonce`(16바이트 base64url), `x-bitten-sig`(base64url, P-256 원시 r‖s). 서명 대상 `METHOD\nPATH(쿼리 포함)\nts\nnonce\nbase64url(SHA-256(본문))`. 시각 차 ±5분 밖 `401 link.clock`, 10분 안 같은 nonce `401 link.replay`, 고정 키 불일치 `401 link.keyMismatch`, 모르는 지문 `401 link.unknownRoom`(존재 여부 비노출, 같은 응답). 쿠키·bearer 토큰 미사용.

## 연결 요청·승인·해제

8. **요청**: B 방장이 「다른 방과 연결」에 A의 연결 코드를 붙여 넣음 = B의 승인. B host가 코드의 도달 주소로 A에 `POST /api/link/requests`. A는 코드 판정(없는 코드·빈 값 `401 link.codeInvalid`, 일치할 때만 만료 `410 link.codeExpired`·재사용 `409 link.codeUsed` 구분, `SHARE-016` 4와 같은 방식), 통과하면 코드 소진 + 연결을 `pending` 저장.
9. **승인**: A 방장 화면에 대기 요청 표시(B 방 이름·안전 번호). A 방장의 「연결」 = A의 승인 → `active`. 「거절」은 요청 삭제. 승인 없이 72시간 지나면 자동 삭제(`expired`). B는 `GET /api/link/requests/:id`로 상태 확인(서명 필수, 5초 이상 간격).
10. **상한**: 방마다 연결 16개, 대기 요청 5개(넘으면 `429 link.tooMany`). 요청 경로 출발지별 분당 5회(`SHARE-001` 3).
11. **해제**: 어느 쪽 방장이든 언제든 「연결 끊기」 → 자기 쪽 연결 삭제 + 상대에게 `DELETE /api/link/connection` 통지(실패해도 자기 쪽 삭제는 유지, 상대는 다음 호출에서 `401 link.unknownRoom`). 해제 순간 그 연결의 대기·진행 위임 작업 취소, 받은 방은 아직 회수 안 된 봉인본 삭제, 맡긴 방은 그 작업을 `canceled`(`link.revoked`)로 표시. 한쪽 해제 = 양쪽 해제(반쪽 연결 없음).
12. **꺼짐 조건**: 함께 쓰기가 꺼져 있거나(`SHARE-001`) funnel이 켜져 있으면 `/api/link/*` 전부 `503 link.disabled`, 연결 코드 발급 불가. 연결 기록은 유지.
13. **감사 기록**: 코드 발급 `linkInvite`, 요청 `linkRequest`, 승인 `link`, 거절·만료 `linkReject`, 해제 `unlink`, 키 불일치 `linkBroken`, 한도 변경 `linkQuota`, 위임 실행 `linkRun`(받은 방·맡긴 방 각각). 프롬프트 원문·값·비밀값 제외(`SHARE-001` 10).

## 전송 경로(RELAY-001 종단간 암호화)

14. **도달 주소**: `LinkEndpointDto` 두 종류. `relay` = 그 방 중계 주소(`<중계>/r/<방 ID>/`) + PC 공개키 + psk(`RELAY-001` 8·9), `tailnet` = `tailscale serve` HTTPS 주소(같은 tailnet·노드 공유일 때만). funnel 주소 금지. 연결 코드(`e`)와 연결 요청(B의 주소)에 실려 서로 상대 주소 보유. 자기 주소는 중계가 설정돼 있으면 `relay`, 없으면 `tailnet`(서로 다른 tailnet이 보통).
15. **채널**: 방 사이 HTTP는 `relay`이면 `RELAY-001` 7·8 종단간 채널(방 host가 폰 자리의 소켓 사용), 중계는 암호문만 봄. `tailnet`이면 Tailscale 암호화. 두 경우 모두 응용층 신원은 7 서명으로만 판정(전송로가 열렸다는 사실은 권한 아님).
16. **원격 표시**: 방 사이 요청은 늘 원격(`RELAY-001` 6). 루프백 방장·tailnet 방장 판정(`SHARE-001` 11)에 쓰지 않음. 방 사이 주체는 `/api/link/*` 허용 목록 밖 전부 `403`.
17. **크기**: 프레임 상한 8 MiB(`RELAY-001` 3) 때문에 결과는 조각 받기(23 `parts`, 조각당 4 MiB 이하). 요청 본문 32KB(`SHARE-001` 7).

## 공유 범위와 위임 실행(SHARE-008 확장)

18. **연결에 공개**: 방장이 연결마다 공개할 워크플로 선택(`PUT API.shareLinkPublished`, 기본 없음). 방 안 공개(`SHARE-001` 공개 워크플로)와 별개 목록이고, 그 부분집합만 허용(방 안 공개를 끄면 연결 공개에서도 빠짐). 상대 방에 보이는 것은 이름·바꿀 칸 정의·출력 종류·대기 수뿐, 그래프·모델 경로·엔진 이름·주소 비노출.
19. **값만 보냄**: 위임 실행 본문은 `{requestId, workflowId, values, recipient}`만(엄격 스키마). `values` 규칙은 `SHARE-001` 5·6·7 그대로(공개 칸만, 하나라도 섞이면 통째로 `400`, 업로드 `415`). 맡긴 방의 워크플로·그래프는 상대 방으로 보내지 않음(그래프 주입 차단, `ADR-0016` #4).
20. **디스크 없는 실행**: 받은 방은 위임 작업을 `SHARE-008` 1·2 참여자 실행과 같은 경로로 실행(웹소켓 출력·기록 삭제·`member.nodeMissing` `503`). 엔진 선택은 받은 방 배정 규칙(맡긴 방이 엔진 지정 불가). 배정 단위는 작업 하나, 작업 안의 단계 분산은 받은 방 엔진의 RemoteWorker 그래프 담당(`ADR-0041` 4).
21. **봉인**: 받은 방은 결과와 실행 값을 `recipient`(맡긴 사람의 봉인 공개키)로 `SHARE-008` 3 방식(임시 ECDH P-256 + HKDF-SHA256 + AES-256-GCM)으로 봉인, 봉인본만 보관. 평문 값은 실행 동안 메모리에만. 받은 방 방장 화면·API는 위임 결과를 열지 못함(`SHARE-008` 7과 같음).
22. **받는 사람 키**: 맡긴 사람이 참여자면 그 참여자 봉인 공개키(`SHARE-008` 5), 방장이면 맡긴 방 host의 연결 봉인 키(방 키와 별개 ECDH P-256, `room-key.json`에 함께 보관). 맡긴 방 host는 참여자 봉인본을 풀지 않고 그대로 저장(`SHARE-008` 6 경로로 참여자 기기가 엶), 방장 결과는 풀어서 방장 갤러리에 저장.
23. **회수**: 맡긴 방이 받은 방에서 끌어옴(받은 방이 밀지 않음). 완료 뒤 `GET .../result`로 조각 목록, `GET .../result/parts/:n`으로 받고, 다 받으면 `DELETE .../result`로 확인 → 받은 방이 봉인본 삭제. 회수 안 된 봉인본은 완료 뒤 24시간에 삭제(`410 link.resultExpired`).
24. **참여자의 위임**: 맡긴 방 참여자가 연결된 방 워크플로를 쓰려면 맡긴 방 방장이 그 연결에 「참여자도 쓰기」(`membersMayUse`, 기본 꺼짐)를 켜야 함. 받은 방에는 맡긴 사람 이름·id 비전송(주체는 연결 하나). 받은 방 승인 화면에 "이 방 사람들의 작업도 받을 수 있음" 표시.

## 한도·실패 책임

25. **이중 차감**: 위임 작업 하나는 두 한도에서 각각 셈. 받은 방은 연결 한도(`LinkQuotaDto`, `SHARE-017` 1·3 판정 `quotaVerdict` 그대로, 주체 = 연결)로 그 방 전체를, 맡긴 방은 맡긴 참여자의 `SHARE-017` 한도로 사람별을 제한. 맡긴 방 방장 작업은 맡긴 방 한도 없음.
26. **기본 연결 한도**: 새 연결은 `{maxRuns: 20, per: 'day'}`, 동시 대기 2건(`maxQueued`). 받은 방 방장이 바꿈(`PUT API.shareLinkQuota`, 빈 객체 = 해제). 판정 순서는 맡긴 방(사람별) → 받은 방(연결별), 앞에서 막히면 상대에게 보내지 않음.
27. **거절 응답**: 받은 방 판정 `expired` `410 link.quotaExpired`, `exhausted` `429 link.quotaExhausted`, 대기 상한 `429 link.queueFull`, 연결에 공개 안 된 워크플로 `404 link.notShared`, 잠시 멈춤 `503`(`SHARE-001` 9). 거절은 작업을 만들지 않음.
28. **세는 기준**: 각 방이 자기 기록으로 셈. `failed`·`canceled`는 양쪽 모두 제외(`SHARE-017` 3). 받은 방은 실행이 끝난 작업을 회수 여부와 무관하게 셈(GPU 사용). 맡긴 방은 회수 실패(`link.resultExpired`·`link.unreachable`) 작업을 `failed`로 두어 제외. GPU 분은 받은 방 측정값, 맡긴 방에는 참고 표시(검증 불가 값).
29. **재시도 주체**: 작업 실패의 자동 재시도 없음(중복 GPU·이중 차감 방지). 다시 실행은 맡긴 사람이 직접(새 `requestId`). 전송 재시도만 맡긴 방 host 담당: 같은 `requestId`는 받은 방이 24시간 동안 같은 `jobId`로 응답(멱등).
30. **시간 초과**: 받은 방 대기 10분 넘으면 받은 방이 취소 + `failed`(`link.queueTimeout`). 실행 중 끊김은 받은 방이 계속 실행, 맡긴 방은 다시 닿으면 상태 확인. 맡긴 방이 24시간 동안 닿지 못하면 `failed`(`link.unreachable`). 상태 확인 간격 5초 이상.
31. **취소**: 맡긴 사람은 자기 위임 작업만 취소(`JOB-005` 4·8, 맡긴 방이 `POST /api/link/jobs/:id/cancellations` 전달). 받은 방 방장은 `HOST-007` 지금 쓰는 중 목록에서 "연결된 방 {이름}" 작업을 하나씩 취소(`POST API.shareJobCancel`과 같은 판정, 감사 기록 `cancel`).
32. **책임 표시**: 실패 사유는 어느 방에서 난 것인지 구분해 표시(`origin: 'local' | 'peer'`). 받은 방 사유 코드는 위 목록과 `SHARE-008`의 것만 전달, 받은 방 내부 메시지·경로 비전달.

## 참여자 일꾼 제공(Colab만 있는 사람)

휴대폰·Colab만 있는 사람은 방을 갖지 않고 다른 방의 참여자로 들어가 GPU를 일꾼으로 제공(`ADR-0041` 5).

33. **제공**: 참여자가 Colab 노트북(`HOST-006` 1)이 낸 일꾼 코드(`bw1.`, contracts `parseWorkerCode`)를 「GPU 보태기」에 붙여 넣음 → `POST API.memberWorkers {code, acknowledged: true}`. 붙이기 전에 Colab 약관 안내(`ADR-0040`, 다른 사람 방 작업에 쓰이면 약관 위험) 동의 필수, 없으면 `400`. 상태 `pending`.
34. **승인**: 방장이 사람·GPU 화면에서 승인해야 엔진(`role: 'worker'`, `HOST-006` 3·4) 등록. 주소 정책·응답 확인은 `HOST-004`·`HOST-006` 3 그대로. 토큰은 저장만, 방장·다른 참여자 응답에 미포함. 일꾼 항목에 제공자 이름 표시(`HOST-007`).
35. **회수·만료**: 제공한 참여자는 언제든 `DELETE API.memberWorker` → 엔진 삭제 + 토큰 폐기. `endsAt`이 지나거나 그 참여자가 나가거나(`SHARE-007`) 내보내지면 자동 삭제. 참여자당 일꾼 2개.
36. **믿음 경계**: 참여자 일꾼을 거친 단계의 값(프롬프트·conditioning·잠재 이미지)은 그 일꾼 주인이 볼 수 있음. 그래서 참여자 실행(`SHARE-008`)·위임 실행(20)의 서버 사본에 RemoteWorker 노드가 방장 아닌 사람의 일꾼을 가리키면 거절(`403 worker.untrusted`). 일꾼 제공자 본인의 실행만 예외. 방장 본인 실행은 허용하되 승인 화면에 "이 일꾼을 거친 단계는 {이름}님이 볼 수 있음" 표시.

## contracts 형태

- 위치: `packages/contracts/src/link.ts`(새 파일), 경로는 `paths.ts`의 `API`, 판정 순수 함수는 `packages/domain`. 스키마는 valibot `strictObject`(`share.ts`와 같은 방식).

| 이름                     | 필드(타입)                                                                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `RoomKeyDto`             | `kty:'EC'` · `crv:'P-256'` · `x:string` · `y:string`(`SealKeyDto`와 같은 모양, 용도 서명)                                                                                                                                                                                                  |
| `LinkEndpointDto`        | `{kind:'relay', url:string, key:string, psk:string}` \| `{kind:'tailnet', url:string}` · `url` https만·256자 이하                                                                                                                                                                          |
| `LinkCode`               | `encodeLinkCode`·`parseLinkCode`(`worker-code.ts` 방식, 접두 `bl1.`) · `{name:string(1~32), fingerprint:string(43), secret:string(43), expiresAt:number, endpoint:LinkEndpointDto}`                                                                                                        |
| `LinkInviteCreateDto`    | `ttlMin?:number(10~1440, 기본 60)` → 응답 `{code:string, expiresAt:number}`                                                                                                                                                                                                                |
| `LinkJoinDto`            | `code:string`(B 방장이 자기 host에 제출)                                                                                                                                                                                                                                                   |
| `LinkRequestDto`         | `secret:string(43)` · `roomKey:RoomKeyDto` · `name:string(1~32)` · `endpoint:LinkEndpointDto` · `ts:number` · `sig:string`                                                                                                                                                                 |
| `LinkRequestResultDto`   | `requestId:string` · `roomKey:RoomKeyDto` · `sig:string`(A가 `requestId`+B 지문 서명) · `status:'pending'\|'active'\|'rejected'\|'expired'`                                                                                                                                                |
| `LinkQuotaDto`           | `MemberQuotaDto` 필드 + `maxQueued?:number(1~10, 기본 2)`                                                                                                                                                                                                                                  |
| `LinkDto`                | `id:string` · `name:string` · `fingerprint:string` · `safetyNumber:string` · `status:'pending-in'\|'pending-out'\|'active'\|'broken'` · `createdAt:number` · `quota:LinkQuotaDto` · `runs:number` · `gpuMin:number` · `published:string[]` · `membersMayUse:boolean` · `reachable:boolean` |
| `LinkSettingsDto`        | `membersMayUse?:boolean`(엄격, 방장 전용)                                                                                                                                                                                                                                                  |
| `LinkWorkflowDto`        | `id:string` · `name:string` · `exposed:MemberWorkflowDto['exposed']` · `output:'image'\|'audio'` · `waiting:number`                                                                                                                                                                        |
| `LinkRunDto`             | `requestId:string(uuid)` · `workflowId:string` · `values:Record<string, string\|number\|boolean>` · `recipient:SealKeyDto`                                                                                                                                                                 |
| `LinkJobDto`             | `jobId:string` · `status:'queued'\|'running'\|'done'\|'failed'\|'canceled'` · `position?:number` · `error?:string` · `gpuMin?:number` · `resultExpiresAt?:number`                                                                                                                          |
| `LinkResultDto`          | `jobId:string` · `to:string`(받는 키 id 43자) · `parts:number` · `bytes:number` · `kind:'image'\|'audio'` · 조각 본문은 `임시 공개키 65B ‖ IV 12B ‖ 암호문 ‖ 태그 16B`(`EnvelopeDto.box`와 같은 배치)                                                                                      |
| `MemberRunDto` 확장      | `link?:string`(연결 id, 없으면 방 안 실행)                                                                                                                                                                                                                                                 |
| `MemberWorkflowDto` 확장 | `link?:{id:string, name:string}`(연결된 방 워크플로 표시)                                                                                                                                                                                                                                  |
| `MemberWorkerOfferDto`   | `code:string`(`bw1.`) · `acknowledged:true`                                                                                                                                                                                                                                                |
| `MemberWorkerDto`        | `id:string` · `status:'pending'\|'active'` · `endsAt?:number` · `provider:string`(이름) · 토큰·주소 미포함                                                                                                                                                                                 |

| 키(`API.`)            | 메서드·경로                                      | 호출 주체          | 응답                            |
| --------------------- | ------------------------------------------------ | ------------------ | ------------------------------- |
| `shareLinks`          | `GET /api/share/links`                           | 방장               | `200 LinkDto[]`                 |
| `shareLinkInvites`    | `POST /api/share/link-invites`                   | 방장 기기          | `201 {code, expiresAt}`         |
| `shareLinks`          | `POST /api/share/links` (`LinkJoinDto`)          | 방장(B)            | `201 LinkDto`(`pending-out`)    |
| `shareLinkApproval`   | `PUT /api/share/links/:id/approval`              | 방장(A)            | `200 LinkDto`(`active`)         |
| `shareLink`           | `DELETE /api/share/links/:id`                    | 방장               | `204`(거절·해제 겸용)           |
| `shareLink`           | `PATCH /api/share/links/:id` (`LinkSettingsDto`) | 방장               | `200 LinkDto`                   |
| `shareLinkQuota`      | `PUT /api/share/links/:id/quota`                 | 방장               | `204`                           |
| `shareLinkPublished`  | `PUT /api/share/links/:id/published`             | 방장               | `204`(`SharePublishedDto` 모양) |
| `linkRequests`        | `POST /api/link/requests`                        | 상대 방(코드 보유) | `202 LinkRequestResultDto`      |
| `linkRequest`         | `GET /api/link/requests/:id`                     | 상대 방(서명)      | `200 LinkRequestResultDto`      |
| `linkConnection`      | `DELETE /api/link/connection`                    | 상대 방(서명)      | `204`                           |
| `linkWorkflows`       | `GET /api/link/workflows`                        | 상대 방(서명)      | `200 LinkWorkflowDto[]`         |
| `linkRuns`            | `POST /api/link/runs`                            | 상대 방(서명)      | `202 LinkJobDto`                |
| `linkJob`             | `GET /api/link/jobs/:id`                         | 상대 방(서명)      | `200 LinkJobDto`                |
| `linkJobCancel`       | `POST /api/link/jobs/:id/cancellations`          | 상대 방(서명)      | `204`                           |
| `linkJobResult`       | `GET`·`DELETE /api/link/jobs/:id/result`         | 상대 방(서명)      | `200 LinkResultDto` · `204`     |
| `linkJobResultPart`   | `GET /api/link/jobs/:id/result/parts/:n`         | 상대 방(서명)      | `200` 이진 조각                 |
| `memberWorkers`       | `GET`·`POST /api/member/workers`                 | 참여자             | `200 MemberWorkerDto[]` · `201` |
| `memberWorker`        | `DELETE /api/member/workers/:id`                 | 제공한 참여자      | `204`(남의 id `404`)            |
| `shareWorkers`        | `GET /api/share/workers`                         | 방장               | `200 MemberWorkerDto[]`         |
| `shareWorkerApproval` | `PUT /api/share/workers/:id/approval`            | 방장               | `200 MemberWorkerDto`           |
| `shareWorker`         | `DELETE /api/share/workers/:id`                  | 방장               | `204`(거절·삭제 겸용)           |

- 판정 순수 함수(domain): `linkCodeVerdict(stored, secret, now)` · `linkSigVerdict(pinned, headers, bodyHash, now, seenNonce)` · `linkRunVerdict(link, workflow, values)` · `quotaVerdict`(`SHARE-017` 재사용) · `workerTrust(graph, workers, runner)`.
- 정책 객체 하나: host `LinkPolicy`가 `/api/link/*` 서명·허용 목록·한도를 한 곳에서 판정(`ADR-0016`의 참여자 정책 객체와 같은 방식, 라우트에 분기 분산 금지).

## 화면(검수: `App/방장/설정/방 공유/방 연결`, 홈 연결된 방 칩은 `share_018_e2e_one_surface`)

- 방장 설정 「다른 방과 연결」: 연결 코드 만들기·붙여 넣기, 대기 요청(방 이름·안전 번호·「연결」·「거절」), 연결 목록(상태·오늘 사용·한도·공개 워크플로·「참여자도 쓰기」·「연결 끊기」), `broken`은 빨간 줄 + "상대 방 열쇠가 바뀜 · 다시 연결 필요".
- 실행 화면: 연결된 방 워크플로는 내 워크플로 옆에 방 이름 표지로 표시, 방 전환 없음(`ADR-0041` 3). 대기열 줄(`JOB-005` 1)은 받은 방 대기 수 사용.
- 참여자 「GPU 보태기」: 일꾼 코드 붙여 넣기·약관 동의·상태·「그만 보태기」.

## 범위 밖

- 맡긴 방 그래프를 상대 방에서 실행(그래프 주입·임의 노드 실행, `ADR-0016` #4), 상대 워크플로 그래프 가져오기, 이미지 업로드 입력.
- 악의적 받은 방: host 코드를 고쳐 메모리·웹소켓에서 값과 결과를 가로채는 것(`SHARE-008` 범위 밖과 같음). 받은 방이 보고한 GPU 분·상태의 진위.
- 세 방 이상 중계(연결의 연결), 방 키 교체·백업 복원, 방 사이 계정 연동(`SHARE-005` 범위 밖), 휴대폰만의 방.
- tailnet ACL·노드 공유·중계 배포 설정(제안만, `AGENTS.md` 승인·보안).

## 남은 위험

- 연결 코드는 도달 주소의 psk를 담아 중계 페어링 링크와 같은 무게. 코드가 엿보이면 1회용 비밀이 먼저 쓰일 수 있음 → 안전 번호 대조·승인 화면 확인으로 완화.
- 받은 방은 실행 동안 값(프롬프트)을 평문으로 다룸(실행에 필요). 크기·시각·봉인 받는 키 id(사람별로 같음)는 받은 방에 보이는 메타데이터.

## 검증

- 시나리오: `apps/host/features/SHARE-018.feature`(코드 1회용·만료·없는 코드 같은 응답, 지문 불일치 중단, 승인 전 위임 거절, 서명 시각·nonce 재사용 거절, 키 바뀌면 `broken`, 해제 시 양쪽 작업 취소, 공개 칸 밖 값 거절, 봉인본만 보관·받은 방 방장 못 엶, 조각 회수 뒤 삭제, 24시간 뒤 삭제, 이중 한도 차감·실패 제외, `requestId` 멱등, 대기 10분 초과, 참여자 일꾼 승인·회수·`worker.untrusted`)
- 단위: `share_018_*`(contracts 코드 왕복·서명 대상 직렬화, domain 판정 함수)
- 앱 흐름: `share_018_e2e_*`(두 host + 가짜 ComfyPort + 시험 중계, 운영 데이터 미사용)
